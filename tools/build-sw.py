#!/usr/bin/env python3
"""Writes the list of files to keep offline into sw.js. Run after adding pages, scripts or images:
   python3 tools/build-sw.py"""
import glob, json, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(root)
pats = ['*.html', 'css/*.css', 'js/*.js', 'js/vendor/*.js', 'assets/*.png', 'projects/index.json', 'projects/*/project.json', 'projects/*/circuit.json',
        'projects/*/*.jpg', 'projects/*/*.png', 'projects/*/slides/*.jpg', 'event.json', 'changelog.json', 'manifest.webmanifest',
        'firmware/manifest.json', 'firmware/*/*.hex', 'firmware/*/*.ino', './']
files = []
for p in pats:
    files += ['./'] if p == './' else sorted(glob.glob(p))
# The PDF reader is only used in Control Centre (Add from PDF); keep it out of every visitor's offline copy
files = [f.replace(os.sep, '/') for f in files if not f.startswith('tools/') and 'vendor/pdf' not in f and f != 'js/pdfimport.js']
sw = open('sw.js').read()
sw = re.sub(r'const PRECACHE = \[.*?\];', 'const PRECACHE = ' + json.dumps(files) + ';', sw, flags=re.S)
version = re.search(r"var VERSION = '([^']+)'", open('js/core.js').read()).group(1)
sw = re.sub(r"const VERSION = '[^']+';", "const VERSION = '%s';" % version, sw)
open('sw.js', 'w').write(sw)
print(len(files), 'files, version', version)
