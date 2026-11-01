on run
	set appBundlePath to POSIX path of (path to me)
	set projectPath to do shell script "/usr/bin/dirname " & quoted form of appBundlePath
	set runtimePath to appBundlePath & "Contents/Resources/runtime"
	set serverPath to runtimePath & "/server.mjs"
	set observerAppPath to projectPath & "/observer-macos/AEVN Observer.app"
	set homePath to POSIX path of (path to home folder)
	set nodeCandidates to {homePath & ".local/bin/node", "/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"}
	set nodePath to ""
	repeat with candidatePath in nodeCandidates
		set candidateText to contents of candidatePath
		try
			do shell script "/bin/test -x " & quoted form of candidateText
			set nodePath to candidateText
			exit repeat
		end try
	end repeat
	if nodePath is "" then
		display alert "AEVN needs Node.js" message "Node.js could not be found on this Mac."
		return
	end if

	set statusCode to do shell script "/usr/bin/curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5173/api/health || true"
	if statusCode is not "200" then
		set serviceCommand to "cd /tmp && /usr/bin/nohup /usr/bin/env NODE_ENV=production AEVN_OBSERVER_APP=" & quoted form of observerAppPath & " " & quoted form of nodePath & " " & quoted form of serverPath & " </dev/null > /tmp/aevn-diagnostic.log 2>&1 &"
		do shell script serviceCommand

		repeat 20 times
			delay 0.5
			set statusCode to do shell script "/usr/bin/curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5173/api/health || true"
			if statusCode is "200" then exit repeat
		end repeat

		if statusCode is not "200" then
			display alert "AEVN could not start" message "The local app did not become ready. Details were saved to /tmp/aevn-diagnostic.log."
			return
		end if
	end if
	open location "http://127.0.0.1:5173"
end run
