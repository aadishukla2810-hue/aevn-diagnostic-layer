import AppKit
import CoreMedia
import MetalKit
import ScreenCaptureKit

// One compositor surface. A screen stream supplies the refraction texture only
// while a recording is active; idle and paused controls use AppKit glass.
@available(macOS 14.0, *)
@MainActor
final class LiveLiquidGlassView: MTKView, MTKViewDelegate, SCStreamOutput, SCStreamDelegate {
    private struct Uniforms {
        var resolution: SIMD2<Float>
        var time: Float
        var visibleWidth: Float
    }

    var onFrameAvailable: (() -> Void)?
    var visibleWidth: CGFloat = 206 {
        didSet { if visibleWidth != oldValue { draw() } }
    }
    private var activeStream: SCStream?
    private var captureEnabled = false
    private var streamTask: Task<Void, Never>?
    private var wakeObserver: NSObjectProtocol?
    private var targetScreen: NSScreen?
    private var targetCaptureFrame: NSRect?
    private var captureGeneration = 0
    private var hasReceivedFrame = false
    private var capturedTexture: MTLTexture?
    private var latestCVTexture: CVMetalTexture?
    private let textureCache: CVMetalTextureCache
    private let commandQueue: MTLCommandQueue
    private let pipeline: MTLRenderPipelineState
    private let streamQueue = DispatchQueue(label: "io.aevn.recorder.glass-frames", qos: .userInteractive)
    private let startTime = ProcessInfo.processInfo.systemUptime

    override init(frame frameRect: NSRect, device: MTLDevice?) {
        let gpu = device ?? MTLCreateSystemDefaultDevice()!
        commandQueue = gpu.makeCommandQueue()!
        var cache: CVMetalTextureCache?
        CVMetalTextureCacheCreate(kCFAllocatorDefault, nil, gpu, nil, &cache)
        textureCache = cache!
        let library = try! gpu.makeLibrary(source: Self.shaderSource, options: nil)
        let descriptor = MTLRenderPipelineDescriptor()
        descriptor.vertexFunction = library.makeFunction(name: "glassVertex")
        descriptor.fragmentFunction = library.makeFunction(name: "glassFragment")
        descriptor.colorAttachments[0].pixelFormat = .bgra8Unorm
        descriptor.colorAttachments[0].isBlendingEnabled = true
        descriptor.colorAttachments[0].sourceRGBBlendFactor = .sourceAlpha
        descriptor.colorAttachments[0].destinationRGBBlendFactor = .oneMinusSourceAlpha
        pipeline = try! gpu.makeRenderPipelineState(descriptor: descriptor)
        super.init(frame: frameRect, device: gpu)
        colorPixelFormat = .bgra8Unorm
        clearColor = MTLClearColorMake(0, 0, 0, 0)
        layer?.isOpaque = false
        isPaused = true
        enableSetNeedsDisplay = false
        delegate = self
        wakeObserver = NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.didWakeNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in self?.restartStream() }
        }
    }

    required init(coder: NSCoder) { fatalError("Created in code") }

    deinit {
        if let wakeObserver { NSWorkspace.shared.notificationCenter.removeObserver(wakeObserver) }
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        restartStream()
    }

    func screenDidChange(to screen: NSScreen, captureFrame: NSRect) {
        targetScreen = screen
        targetCaptureFrame = captureFrame
        restartStream()
    }

    func setCaptureEnabled(_ enabled: Bool) {
        guard captureEnabled != enabled else { return }
        captureEnabled = enabled
        restartStream()
    }

    func clearFrame() {
        capturedTexture = nil
        latestCVTexture = nil
        draw()
    }

    private func restartStream() {
        captureGeneration += 1
        let generation = captureGeneration
        streamTask?.cancel()
        let oldStream = activeStream
        activeStream = nil
        hasReceivedFrame = false
        clearFrame()
        streamTask = Task { [weak self] in
            if let oldStream { try? await oldStream.stopCapture() }
            guard let self, self.captureEnabled else { return }
            while !Task.isCancelled, self.captureEnabled, self.window != nil, self.captureGeneration == generation {
                if CGPreflightScreenCaptureAccess(), await self.startStream(generation: generation) {
                    return
                }
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }

    private func startStream(generation: Int) async -> Bool {
        guard let window, let screen = targetScreen ?? window.screen else { return false }
        do {
            let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
            let displayID = (screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value
                ?? CGMainDisplayID()
            guard let display = content.displays.first(where: { $0.displayID == displayID }) else { return false }
            let own = content.applications.filter { $0.bundleIdentifier == Bundle.main.bundleIdentifier }
            let filter = SCContentFilter(display: display, excludingApplications: own, exceptingWindows: [])
            let displayBounds = CGDisplayBounds(displayID)
            let frame = targetCaptureFrame ?? window.frame
            let config = SCStreamConfiguration()
            config.sourceRect = CGRect(
                x: frame.minX - displayBounds.minX,
                y: screen.frame.maxY - frame.maxY,
                width: frame.width,
                height: frame.height
            )
            config.width = max(1, Int(frame.width * screen.backingScaleFactor))
            config.height = max(1, Int(frame.height * screen.backingScaleFactor))
            config.minimumFrameInterval = CMTime(value: 1, timescale: 30)
            config.queueDepth = 3
            config.pixelFormat = kCVPixelFormatType_32BGRA
            config.showsCursor = false
            config.capturesAudio = false
            let stream = SCStream(filter: filter, configuration: config, delegate: self)
            try stream.addStreamOutput(self, type: .screen, sampleHandlerQueue: streamQueue)
            guard captureGeneration == generation else { return false }
            activeStream = stream
            try await stream.startCapture()
            for _ in 0..<20 {
                if captureGeneration != generation { break }
                if hasReceivedFrame { return true }
                try? await Task.sleep(for: .milliseconds(100))
            }
            try? await stream.stopCapture()
            if activeStream === stream { activeStream = nil }
            return false
        } catch {
            activeStream = nil
            return false
        }
    }

    nonisolated func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen,
              let buffer = CMSampleBufferGetImageBuffer(sampleBuffer),
              CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_32BGRA else { return }
        Task { @MainActor [weak self] in
            guard let self, self.activeStream === stream else { return }
            var cvTexture: CVMetalTexture?
            let result = CVMetalTextureCacheCreateTextureFromImage(
                kCFAllocatorDefault, self.textureCache, buffer, nil,
                .bgra8Unorm, CVPixelBufferGetWidth(buffer), CVPixelBufferGetHeight(buffer), 0, &cvTexture
            )
            guard result == kCVReturnSuccess, let cvTexture,
                  let texture = CVMetalTextureGetTexture(cvTexture) else { return }
            self.latestCVTexture = cvTexture
            self.capturedTexture = texture
            self.hasReceivedFrame = true
            self.draw()
            self.onFrameAvailable?()
        }
    }

    nonisolated func stream(_ stream: SCStream, didStopWithError error: Error) {
        Task { @MainActor [weak self] in
            guard let self, self.activeStream === stream else { return }
            self.restartStream()
        }
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

    func draw(in view: MTKView) {
        guard let pass = currentRenderPassDescriptor,
              let drawable = currentDrawable,
              let buffer = commandQueue.makeCommandBuffer(),
              let encoder = buffer.makeRenderCommandEncoder(descriptor: pass) else { return }
        if let capturedTexture {
            var uniforms = Uniforms(
                resolution: SIMD2(Float(drawableSize.width), Float(drawableSize.height)),
                time: Float(ProcessInfo.processInfo.systemUptime - startTime),
                visibleWidth: Float(drawableSize.width * visibleWidth / max(1, bounds.width))
            )
            encoder.setRenderPipelineState(pipeline)
            encoder.setFragmentTexture(capturedTexture, index: 0)
            encoder.setFragmentBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 0)
            encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
        }
        encoder.endEncoding()
        buffer.present(drawable)
        buffer.commit()
    }

    private static let shaderSource = """
    #include <metal_stdlib>
    using namespace metal;
    struct Vertex { float4 position [[position]]; float2 uv; };
    struct Uniforms { float2 resolution; float time; float visibleWidth; };
    vertex Vertex glassVertex(uint id [[vertex_id]]) {
        const float2 points[4] = {{-1,-1},{1,-1},{-1,1},{1,1}};
        Vertex result;
        float2 point = points[id];
        result.position = float4(point,0,1);
        result.uv = float2((point.x+1)*0.5,(1-point.y)*0.5);
        return result;
    }
    fragment float4 glassFragment(Vertex input [[stage_in]],
                                  texture2d<float> iChannel0 [[texture(0)]],
                                  constant Uniforms& uniforms [[buffer(0)]]) {
        constexpr sampler sampler0(coord::normalized,address::clamp_to_edge,filter::linear);
        const float NUM_ZERO = 0.0;
        const float NUM_ONE = 1.0;
        const float NUM_HALF = 0.5;
        const float NUM_TWO = 2.0;
        const float POWER_EXPONENT = 6.0;
        const float MASK_MULTIPLIER_1 = 10000.0;
        const float MASK_MULTIPLIER_2 = 9500.0;
        const float MASK_MULTIPLIER_3 = 11000.0;
        const float LENS_MULTIPLIER = 5000.0;
        const float MASK_STRENGTH_1 = 8.0;
        const float MASK_STRENGTH_2 = 16.0;
        const float MASK_STRENGTH_3 = 2.0;
        const float MASK_THRESHOLD_1 = 0.95;
        const float MASK_THRESHOLD_2 = 0.9;
        const float MASK_THRESHOLD_3 = 1.5;
        const float SAMPLE_RANGE = 4.0;
        const float SAMPLE_OFFSET = 0.5;
        const float GRADIENT_RANGE = 0.2;
        const float GRADIENT_OFFSET = 0.1;
        const float GRADIENT_EXTREME = -1000.0;
        const float LIGHTING_INTENSITY = 0.3;
        // Feed the unmodified lens equations the central viewport of their
        // source canvas, scaled once to the strip's single visible surface.
        float2 iResolution = float2(800.0,450.0);
        float2 viewportScale = float2(0.19,0.36);
        float2 viewportCenter = float2(NUM_HALF,NUM_HALF);
        float2 uv = viewportCenter + (input.uv-NUM_HALF)*viewportScale;
        float2 mouse = iResolution / NUM_TWO;
        float2 m2 = uv - mouse / iResolution;
        float roundedBox = pow(abs(m2.x * iResolution.x / iResolution.y), POWER_EXPONENT)
            + pow(abs(m2.y), POWER_EXPONENT);
        float rb1 = clamp((NUM_ONE-roundedBox*MASK_MULTIPLIER_1)*MASK_STRENGTH_1,NUM_ZERO,NUM_ONE);
        float rb2 = clamp((MASK_THRESHOLD_1-roundedBox*MASK_MULTIPLIER_2)*MASK_STRENGTH_2,NUM_ZERO,NUM_ONE)
            - clamp(pow(MASK_THRESHOLD_2-roundedBox*MASK_MULTIPLIER_2,NUM_ONE)*MASK_STRENGTH_2,NUM_ZERO,NUM_ONE);
        float rb3 = clamp((MASK_THRESHOLD_3-roundedBox*MASK_MULTIPLIER_3)*MASK_STRENGTH_3,NUM_ZERO,NUM_ONE)
            - clamp(pow(NUM_ONE-roundedBox*MASK_MULTIPLIER_3,NUM_ONE)*MASK_STRENGTH_3,NUM_ZERO,NUM_ONE);
        float4 fragColor = float4(NUM_ZERO);
        float transition = smoothstep(NUM_ZERO,NUM_ONE,rb1+rb2);
        if (transition > NUM_ZERO) {
            float2 lens = ((uv-NUM_HALF)*NUM_ONE*(NUM_ONE-roundedBox*LENS_MULTIPLIER)+NUM_HALF);
            float total = NUM_ZERO;
            for (float x=-SAMPLE_RANGE; x<=SAMPLE_RANGE; x++) {
                for (float y=-SAMPLE_RANGE; y<=SAMPLE_RANGE; y++) {
                    float2 offset=float2(x,y)*SAMPLE_OFFSET/iResolution;
                    float2 sourceUV = NUM_HALF + (offset+lens-viewportCenter)/viewportScale;
                    fragColor += iChannel0.sample(sampler0,sourceUV);
                    total += NUM_ONE;
                }
            }
            fragColor /= total;
            float gradient = clamp((clamp(m2.y,NUM_ZERO,GRADIENT_RANGE)+GRADIENT_OFFSET)/NUM_TWO,NUM_ZERO,NUM_ONE)
                + clamp((clamp(-m2.y,GRADIENT_EXTREME,GRADIENT_RANGE)*rb3+GRADIENT_OFFSET)/NUM_TWO,NUM_ZERO,NUM_ONE);
            float4 lighting = clamp(fragColor+float4(rb1)*gradient+float4(rb2)*LIGHTING_INTENSITY,NUM_ZERO,NUM_ONE);
            float2 sourceUV = NUM_HALF + (uv-viewportCenter)/viewportScale;
            fragColor = mix(iChannel0.sample(sampler0,sourceUV),lighting,transition);
        } else {
            float2 sourceUV = NUM_HALF + (uv-viewportCenter)/viewportScale;
            fragColor = iChannel0.sample(sampler0,sourceUV);
        }
        // A hairline sampled from the current desktop keeps the contour in
        // step with each color underneath it, including background gradients.
        fragColor.rgb *= 0.60;
        float2 pixel = input.uv * uniforms.resolution;
        float width = clamp(uniforms.visibleWidth, 1.0, uniforms.resolution.x);
        float radius = min(uniforms.resolution.y * 0.5, width);
        float edgeDistance;
        if (pixel.x <= width - radius) {
            edgeDistance = min(min(pixel.x, pixel.y), uniforms.resolution.y - pixel.y);
        } else {
            float2 center = float2(width - radius, uniforms.resolution.y * 0.5);
            edgeDistance = min(pixel.x, radius - length(pixel - center));
        }
        float edgeStroke = 1.0 - smoothstep(0.0, 3.25, edgeDistance);
        float3 background = iChannel0.sample(sampler0, input.uv).rgb;
        float brightness = dot(background, float3(0.2126, 0.7152, 0.0722));
        float3 strokeColor = clamp(background * 1.25 + 0.16, 0.0, 1.0);
        fragColor.rgb = mix(fragColor.rgb, strokeColor, edgeStroke * (0.28 + 0.28 * (1.0 - brightness)));
        return fragColor;
    }
    """
}
