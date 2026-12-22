export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is QRStudio really free?",
    a: "Yes. Every feature — logos, gradients, SVG export, high-resolution downloads and saved designs — is free, with no sign-up, watermarks or usage limits. You can use the codes for personal and commercial projects.",
  },
  {
    q: "Do the QR codes expire?",
    a: "No. QRStudio stores your link, Wi-Fi details or contact information directly in the QR code. The code stays readable even if QRStudio goes offline. If it links to a website, the page still needs to be available at that address.",
  },
  {
    q: "Is my data private?",
    a: "Yes. QR codes are generated entirely in your browser. Your content, Wi-Fi passwords and logos are never uploaded to a server, and saved designs live only in your browser's local storage. There are no analytics or tracking scripts.",
  },
  {
    q: "Can I add my logo to a QR code?",
    a: "Yes. Open the Logo tab and choose a PNG, JPG, WebP, GIF or SVG file. QRStudio raises the error correction level when space permits and warns you if the logo could make scanning difficult.",
  },
  {
    q: "Which file format should I download?",
    a: "Use SVG for print and design tools — it's vector and scales to any size without blurring. Use PNG for websites, documents and social media (it supports transparent backgrounds). JPEG is handy where PNG isn't accepted; it always has a solid background.",
  },
  {
    q: "How big should I print my QR code?",
    a: "A good rule is at least 2 × 2 cm (0.8 in) for close-range scanning, and roughly one tenth of the scanning distance for posters — e.g. 10 cm wide for scanning from 1 m. Dense codes with lots of content need to be larger.",
  },
  {
    q: "Will a colored or styled QR code still scan?",
    a: "Usually, as long as the dots are clearly darker than the background. QRStudio checks contrast, quiet zone, logo coverage and density as you design, and decodes the finished image with an independent QR reader so you can see that it scans before you download.",
  },
  {
    q: "What is error correction?",
    a: "QR codes store redundant data so they can still be read when partly damaged or covered. Levels are L (7%), M (15%), Q (25%) and H (30%). Higher levels make codes more robust — and let you add a logo — at the cost of a denser pattern.",
  },
  {
    q: "Can I edit a QR code after printing it?",
    a: "The content of a static QR code can't change once printed — that's what makes it permanent and private. You can, however, reopen a saved design, change it and print a new version. For a link you may want to change later, point the code at a page on your own website that you control.",
  },
  {
    q: "How do Wi-Fi QR codes work?",
    a: "A Wi-Fi QR code contains your network name, security type and password in a standard format. Scanning it with the iPhone or Android camera offers to join the network — no typing required.",
  },
];
