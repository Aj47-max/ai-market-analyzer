from pathlib import Path
from PIL import Image

root = Path('/home/ubuntu/ai-market-analyzer/assets/images')
for filename in ['icon.png', 'splash-icon.png', 'favicon.png', 'android-icon-foreground.png']:
    path = root / filename
    image = Image.open(path).convert('RGB')
    image.thumbnail((768, 768), Image.Resampling.LANCZOS)
    image.save(path, format='PNG', optimize=True, compress_level=9)
    print(filename, path.stat().st_size)
