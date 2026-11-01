"""Privacy-boundary regression checks; synthetic pixels only."""
import importlib.util
from pathlib import Path
import unittest
from PIL import Image, ImageDraw
spec = importlib.util.spec_from_file_location('frame', Path(__file__).resolve().parents[1] / 'workspace/privacy/frame.py')
frame = importlib.util.module_from_spec(spec)
spec.loader.exec_module(frame)

class FrameTests(unittest.TestCase):
    def test_unchanged_cache_and_changed_pixels(self):
        calls=[]
        def read(png):
            calls.append(png)
            return [{'text':'Synthetic', 'box':[4,8,60,20], 'line':['1','1','1']}],None
        image=Image.new('RGB',(1920,1080),'white')
        first=frame.inspect_tiles(image,set(),read)
        self.assertEqual(len(calls),3)
        self.assertEqual(first[1]['words'][0]['box'][1],304)
        keys={t['key'] for t in first}
        second=frame.inspect_tiles(image,keys,read)
        self.assertEqual(len(calls),3)
        self.assertTrue(all(t['reused'] for t in second))
        ImageDraw.Draw(image).rectangle((100,900,200,930),fill='black')
        third=frame.inspect_tiles(image,keys,read)
        self.assertEqual(len(calls),4)
        self.assertEqual(sum(t.get('reused',False) for t in third),2)
        self.assertNotEqual(third[-1]['key'],first[-1]['key'])

    def test_timeout_stays_local_and_retry_is_not_cached(self):
        count=[0]
        def read(_):
            count[0]+=1
            return (None,'ocr_timeout') if count[0]==2 else ([],None)
        image=Image.new('RGB',(1920,1080),'white')
        first=frame.inspect_tiles(image,set(),read)
        failed=[t for t in first if 'error' in t]
        self.assertEqual([t['box'] for t in failed],[[0,296,1920,488]])
        keys={t['key'] for t in first if 'error' not in t}
        recovered=frame.inspect_tiles(image,keys,read)
        self.assertEqual(count[0],4)
        self.assertFalse(any('error' in t for t in recovered))
        self.assertEqual(sum(t.get('reused',False) for t in recovered),2)

if __name__=='__main__':unittest.main()
