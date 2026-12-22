export type Question = { id: string; q: string; a: string };

/** In the order people ask them. The answers stand as text on the page and go to search engines as they are. */
export const questions: readonly Question[] = [
  {
    id: "free",
    q: "Is QRStudio really free?",
    a: "Yes, all of it: logos, gradients, large pictures, SVG and PDF files, posters and saved designs. There is no sign-up, no watermark and no limit. You can use the codes for private and for commercial projects.",
  },
  {
    id: "expire",
    q: "Do the QR codes expire?",
    a: "No. QRStudio stores your link, Wi-Fi details or contact information directly in the QR code. The code stays readable even if QRStudio goes offline. If it links to a website, the page still needs to be available at that address.",
  },
  {
    id: "size",
    q: "How big should I print my QR code?",
    a: "A tenth of the reading distance is enough for up to about 300 characters, and most codes need far less. The less a code holds, the larger its squares are, and the squares are what the camera has to see. The line under your code gives the figure for exactly that code.",
  },
  {
    id: "distance",
    q: "How does QRStudio know from how far a code reads?",
    a: "It photographs your code with a computed phone camera: 1920 pixels across a view 67 degrees wide, with grain, slight blur and a hand that is never quite still. A decoder that shares no code with the generator then tries to read the frames, at a smaller and smaller size, until it fails. Real phones differ, many see further, so take it as a careful estimate. Before you print a thousand, print one.",
  },
  {
    id: "styled",
    q: "Will a coloured or styled QR code still scan?",
    a: "Usually, as long as the pattern is clearly darker than the background. Under Test you see six hard photographs of your own code: from far away, blurred, tilted, in the dark, round a cup and dirty. If one of them fails, QRStudio tries out what helps and offers the change that really does.",
  },
  {
    id: "logo",
    q: "Can I add my logo to a QR code?",
    a: "Yes. Under Logo choose a PNG, JPG, WebP, GIF or SVG picture, or drop one on the page. QRStudio raises the error correction when there is room for it, puts the logo in at a size the code can repair, and tells you how much of that repair it uses. Make it too large and you get a warning.",
  },
  {
    id: "format",
    q: "Which file format should I download?",
    a: "SVG or PDF for printing and for design programs: they are made of outlines and stay sharp at any size. PNG for websites, documents and messages; it can have a transparent background. JPEG only where PNG is not accepted.",
  },
  {
    id: "read",
    q: "Can I give an old code a new look?",
    a: "Yes. Choose “Read a code from a picture” and take a photograph or a screenshot of it. QRStudio puts what it holds into the fields, and you can restyle it, correct it or print it larger. If the code belongs to a service that forwards visitors, the new one goes the same way through that service.",
  },
  {
    id: "many",
    q: "Can I make many codes at once?",
    a: "Yes, up to 2000. Under Many, paste a table or open a CSV file and say which column holds what. Every code is read back first. The ones that read come as a ZIP of pictures or as sheets of stickers with the names underneath, and the page says which rows need a look.",
  },
  {
    id: "correction",
    q: "What is error correction?",
    a: "A QR code holds more than its content, so that it can still be read when a part is dirty, torn or covered. Level L repairs about 7% of it, M 15%, Q 25% and H 30%. A higher level survives more, and a logo needs it, but the squares become smaller.",
  },
  {
    id: "edit",
    q: "Can I edit a QR code after printing it?",
    a: "No. The content is in the pattern itself, so what is printed stays as it is, and nobody can change it from far away. You can open a saved design, change it and print it again. If a link may have to change later, let the code open a page on your own website and change that page.",
  },
  {
    id: "wifi",
    q: "How do Wi-Fi QR codes work?",
    a: "The code holds the name of the network, how it is secured and the password, in a form that phones know. Point the camera of an iPhone or an Android phone at it, and the phone offers to join. Nobody has to type anything.",
  },
];
