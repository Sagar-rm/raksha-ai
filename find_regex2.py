import re

with open('src/pages/Rescue/Rescue.jsx', 'r') as f:
    content = f.read()

# Check for regex patterns that might be misinterpreted
pattern = r'/[^/][^/]*/[gimuys]*'
for match in re.finditer(pattern, content):
    start = match.start()
    line_num = content[:start].count('\n') + 1
    line_start = content.rfind('\n', 0, start) + 1
    line_end = content.find('\n', start)
    if line_end == -1:
        line_end = len(content)
    line = content[line_start:line_end]
    # Check if it's in a string or JSX
    before = content[:start]
    if before.count('"') % 2 == 0 and before.count("'") % 2 == 0 and before.count('`') % 2 == 0:
        # Not in a string
        # Check if in JSX
        if not re.search(r'[=<{]', before[-10:]):
            print(f'Potential regex at line {line_num}: {match.group()}')
            print(f'  Context: {line[:100]}')