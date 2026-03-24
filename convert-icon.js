const sharp = require('sharp');
const fs = require('fs');

async function createProperIco() {
    // Step 1: Convert the source image to a proper 256x256 PNG with alpha channel
    const png256 = await sharp('assets/icon.png')
        .resize(256, 256, { fit: 'contain', background: { r: 20, g: 21, b: 31, alpha: 1 } })
        .png({ compressionLevel: 9 })
        .toBuffer();

    // Also save as proper PNG for tray usage
    fs.writeFileSync('assets/icon_clean.png', png256);
    console.log('Clean 256x256 PNG saved');

    // Step 2: Create multi-size PNGs for ICO
    const sizes = [256, 128, 64, 48, 32, 16];
    const images = [];
    for (const size of sizes) {
        const buf = await sharp(png256)
            .resize(size, size)
            .png()
            .toBuffer();
        images.push({ size, data: buf });
    }

    // Step 3: Build ICO file manually (PNG-in-ICO format)
    // ICO Header: 6 bytes
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);              // Reserved
    header.writeUInt16LE(1, 2);              // Type: ICO
    header.writeUInt16LE(images.length, 4);  // Count

    // Calculate offsets
    const dirEntrySize = 16;
    let offset = 6 + dirEntrySize * images.length;

    const directories = [];
    for (const img of images) {
        const entry = Buffer.alloc(16);
        entry.writeUInt8(img.size < 256 ? img.size : 0, 0);   // Width
        entry.writeUInt8(img.size < 256 ? img.size : 0, 1);   // Height
        entry.writeUInt8(0, 2);              // Colors (0 = no palette)
        entry.writeUInt8(0, 3);              // Reserved
        entry.writeUInt16LE(1, 4);           // Color planes
        entry.writeUInt16LE(32, 6);          // Bits per pixel
        entry.writeUInt32LE(img.data.length, 8); // Data size
        entry.writeUInt32LE(offset, 12);     // Offset
        offset += img.data.length;
        directories.push(entry);
    }

    const ico = Buffer.concat([header, ...directories, ...images.map(i => i.data)]);
    fs.writeFileSync('assets/icon.ico', ico);
    console.log(`ICO file created: ${ico.length} bytes, ${images.length} sizes`);

    // Step 4: Also create a proper 256x256 PNG to replace the bad JPEG-as-PNG
    fs.writeFileSync('assets/icon.png', png256);
    console.log('Replaced icon.png with proper PNG format');
}

createProperIco().catch(console.error);
