const sharp = require('sharp');
const fs = require('fs');

async function createHighResPng() {
    // Generate a clean 512x512 PNG from current icon.png
    await sharp('assets/icon.png')
        .resize(512, 512, { fit: 'contain', background: { r: 20, g: 21, b: 31, alpha: 1 } })
        .png({ compressionLevel: 9 })
        .toFile('assets/icon.png', (err, info) => {
            if (err) console.error(err);
            else console.log('512x512 PNG created!');
        });
}

createHighResPng();
