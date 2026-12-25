import re

with open('src/pages/Rescue/Rescue.jsx', 'r') as f:
    content = f.read()

lines = content.split('\n')
for i, line in enumerate(lines, 1):
    stripped = line.strip()
    if stripped.startswith('//'):
        continue
    # Look for regex pattern /.../ not in JSX
    if re.search(r'/[^/][^/]*/[gimuys]*', line):
        # Check if it's in a string or JSX
        if not re.search(r'[\'"`]', line.split('/')[0]):
            print(f'Line {i}: {line.strip()[:100]}')