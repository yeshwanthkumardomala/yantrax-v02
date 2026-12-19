/* YantraX showcase — project data.
   To add a project: copy one block, change the text, put its photo in /assets
   and make a QR code (assets/qr-<slug>.svg) for showcase.html#<slug>. */
window.YANTRAX_PROJECTS = [
  {
    slug: "sahayak",
    name: "SAHAYAK",
    tagline: "Smart Medicine Dispenser for Elderly People",
    image: "assets/sahayak.jpg",
    qr: "assets/qr-sahayak.svg",
    accent: "#4f8cff",
    about:
      "A smart medicine box that reminds elderly people to take the right medicine at the right time. It speaks a reminder, lights up the correct compartment and opens it automatically.",
    how: [
      "Medicines are placed in Morning, Afternoon, Evening and Night compartments.",
      "At the set time, a buzzer and voice reminder alert the user.",
      "The correct compartment lights up and its lid opens.",
      "The user presses a button to confirm — if not, the alert repeats."
    ],
    parts: ["Arduino Nano", "DS3231 RTC clock", "SG90 servo motors", "DFPlayer Mini + speaker", "LEDs & buzzer", "Push buttons"],
    narration:
      "Hello! I am YantraX. This is SAHAYAK, a smart medicine dispenser for elderly people. At the scheduled time, it sounds a buzzer, plays a voice reminder, lights up the correct compartment and opens the lid automatically. If the user does not confirm, it reminds them again. Scan the QR code to read more on your phone."
  },
  {
    slug: "qurex",
    name: "QUREX",
    tagline: "AI & IoT Counterfeit Medicine Detection",
    image: "assets/qurex.jpg",
    qr: "assets/qr-qurex.svg",
    accent: "#22c55e",
    about:
      "A smart system that helps spot fake medicines. It scans the medicine's QR code, checks it against a trusted database and uses a camera with AI to inspect the packaging.",
    how: [
      "Place the medicine package in the scanning slot.",
      "It reads the QR code and checks a trusted database.",
      "A camera with AI inspects the packaging for signs of tampering.",
      "The screen shows Verified, Suspicious or Unable to Verify — suspicious ones go to a separate compartment."
    ],
    parts: ["Raspberry Pi 5", "Camera module", "QR code scanner", "ESP32 (IoT)", "Touchscreen", "Servo motors & sensors"],
    note: "A QR code or AI result alone cannot prove a medicine is genuine.",
    narration:
      "Next is QUREX, an A.I. and I.o.T. system that helps detect fake medicines. You place a medicine in the scanning slot. It reads the QR code, checks a trusted database, and uses a camera with A.I. to inspect the packaging. The screen then shows Verified, Suspicious, or Unable to Verify, and suspicious medicines are kept separately. Scan the QR code to learn more."
  }
];
