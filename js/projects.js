/* YantraX showcase — project data.
   To add a project: copy one object, change the fields, add its image to /assets
   and a QR code (assets/qr-<slug>.svg) pointing to showcase.html#<slug>. */
window.YANTRAX_PROJECTS = [
  {
    slug: "sahayak",
    name: "SAHAYAK",
    tagline: "Smart Medicine Dispenser for Elderly People",
    category: "Healthcare · Assistive Tech",
    image: "assets/sahayak.jpg",
    qr: "assets/qr-sahayak.svg",
    accent: "#4f8cff",
    abstract:
      "SAHAYAK is a smart medicine reminder and dispenser that helps elderly people take their medicines at the correct time. It gives voice reminders, lights up the correct compartment and opens it automatically.",
    aim:
      "To develop an automated medicine reminder system that provides voice alerts and controlled medicine compartment access.",
    stats: [
      { value: "4", label: "Daily dose slots" },
      { value: "11", label: "Components" },
      { value: "8", label: "Step workflow" },
      { value: "5V", label: "Power supply" }
    ],
    componentsHasPurpose: false,
    components: [
      ["Arduino Nano", "1"],
      ["DS3231 RTC Module", "1"],
      ["SG90 Servo Motor", "1–2"],
      ["DFPlayer Mini", "1"],
      ["Speaker", "1"],
      ["LEDs", "2"],
      ["Buzzer", "1"],
      ["Push Buttons", "2"],
      ["MicroSD Card", "1"],
      ["Medicine Compartment Box", "1"],
      ["5V Power Supply", "1"]
    ],
    steps: [
      ["Load", "Medicines are placed in labelled compartments according to the prescribed schedule."],
      ["Track time", "The RTC module keeps track of the current time."],
      ["Alert", "When the scheduled time arrives, the buzzer turns on."],
      ["Voice reminder", "The speaker plays a recorded voice reminder."],
      ["Show compartment", "An LED lights up the correct medicine compartment."],
      ["Open lid", "The servo motor opens the compartment lid."],
      ["Acknowledge", "The user presses the acknowledgement button after taking the medicine."],
      ["Repeat if missed", "If the reminder is not acknowledged, the system repeats the alert."]
    ],
    features: [
      "Automatic medicine reminders",
      "Voice announcements",
      "LED compartment identification",
      "Servo-operated lid opening",
      "Buzzer alerts",
      "Scheduled time tracking",
      "User acknowledgement"
    ],
    applications: [
      "Elderly care",
      "Home healthcare",
      "Assisted-living facilities",
      "Healthcare exhibitions",
      "STEM education"
    ],
    future: [
      "Telugu voice reminders",
      "Wi-Fi caregiver notifications",
      "Mobile app integration",
      "More medicine compartments",
      "Battery backup",
      "Medicine access tracking"
    ],
    software: null,
    notes: null,
    conclusion:
      "SAHAYAK combines electronics, automation and voice guidance to help elderly people manage their medication schedules — a practical use of embedded systems in healthcare.",
    narration:
      "Hello! I am YantraX, your guide. This is SAHAYAK, a smart medicine dispenser for elderly people. At the scheduled time, it sounds a buzzer, plays a voice reminder, lights up the correct compartment and opens the lid automatically using a servo motor. If the reminder is not acknowledged, it repeats the alert. It runs on an Arduino Nano with a real-time clock and a voice playback module. Scan the QR code to read more on your phone."
  },
  {
    slug: "qurex",
    name: "QUREX",
    tagline: "AI & IoT-Based Counterfeit Medicine Detection and Smart Dispensing System",
    category: "Healthcare · AI + IoT",
    image: "assets/qurex.jpg",
    qr: "assets/qr-qurex.svg",
    accent: "#22c55e",
    abstract:
      "Qurex helps identify potentially counterfeit medicines. It combines QR-code scanning, a camera, AI-assisted packaging analysis and a trusted database, shows the verification result, and keeps suspected and verified medicines in separate compartments.",
    aim:
      "To develop a smart medicine verification system that scans medicine details, detects suspicious packaging, checks trusted database records, and supports secure medicine storage and dispensing.",
    stats: [
      { value: "3", label: "Possible results" },
      { value: "13", label: "Components" },
      { value: "8", label: "Step workflow" },
      { value: "2", label: "Separate compartments" }
    ],
    componentsHasPurpose: true,
    components: [
      ["Raspberry Pi 5", "1", "Main processing unit"],
      ["Camera Module", "1", "Captures medicine packaging"],
      ["QR Code Scanner", "1", "Reads medicine information"],
      ["ESP32", "1", "Hardware control and IoT communication"],
      ["LCD / Touchscreen", "1", "Displays verification results"],
      ["Servo Motors", "2", "Operate compartment doors"],
      ["Load Cell with HX711", "1", "Detects medicine placement"],
      ["IR Sensors", "2", "Detect item presence"],
      ["Wi-Fi Connection", "1", "Online communication"],
      ["Medicine Database", "1", "Stores verification records"],
      ["Collection Compartment", "1", "Stores suspected medicines"],
      ["Verified Medicine Compartment", "1", "Stores verified medicines"],
      ["Power Supply", "1", "Powers the system"]
    ],
    steps: [
      ["Insert", "The user places a medicine package in the scanning area."],
      ["Scan QR", "The scanner reads product details, batch number and expiry where available."],
      ["Check database", "The scanned details are compared with a trusted medicine database."],
      ["AI inspection", "The camera captures the packaging; AI checks for suspicious labels, printing differences and inconsistencies."],
      ["Show result", "The screen shows Verified, Suspicious, or Unable to Verify."],
      ["Separate", "Suspicious medicines go to a separate collection compartment; verified medicines are stored separately."],
      ["Dispense safely", "Dispensing is allowed only after the required prescription and professional checks."],
      ["Report", "Verification details and inventory status are sent to a monitoring dashboard."]
    ],
    results: [
      { label: "Verified", desc: "Information matches trusted records.", tone: "ok" },
      { label: "Suspicious", desc: "Possible inconsistencies detected.", tone: "warn" },
      { label: "Unable to Verify", desc: "Information is incomplete or unavailable.", tone: "bad" }
    ],
    features: [
      "QR-code verification",
      "AI packaging inspection",
      "Trusted database checks",
      "IoT monitoring dashboard",
      "Low-stock alerts",
      "Suspicious product notifications",
      "Separate smart storage",
      "Servo-controlled dispensing"
    ],
    applications: [
      "Pharmaceutical quality assurance",
      "Hospital medicine verification",
      "Pharmacy inventory management",
      "Medicine distribution monitoring",
      "Healthcare exhibitions",
      "Counterfeit awareness programs"
    ],
    future: [
      "Advanced AI packaging detection",
      "NFC-based verification",
      "Mobile app integration",
      "Automatic stock management",
      "Expiry-date monitoring",
      "Pharmacist dashboard",
      "Manufacturer database integration",
      "Advanced tamper detection"
    ],
    software: [
      ["Arduino IDE", "ESP32 programming"],
      ["Python", "Main system programming"],
      ["OpenCV", "Image processing"],
      ["TensorFlow Lite", "AI model processing"],
      ["QR Code Library", "QR-code scanning"],
      ["FastAPI", "Backend development"],
      ["PostgreSQL / MongoDB", "Database management"],
      ["HTML, CSS, JavaScript", "Dashboard development"]
    ],
    notes: [
      "A QR code or AI result alone cannot prove a medicine is genuine.",
      "AI results need trusted database verification.",
      "Suspicious medicines must be handled through authorized procedures.",
      "Prescription medicines must not be dispensed without professional checks.",
      "Exhibition demos use dummy medicine packages."
    ],
    conclusion:
      "Qurex brings together QR scanning, database verification, camera-based inspection and smart storage to demonstrate how AI, IoT and automation can help tackle counterfeit medicines.",
    narration:
      "Next up is QUREX, an A.I. and I.o.T. based counterfeit medicine detection system. You place a medicine package in the scanning slot. It reads the QR code, checks a trusted database, and uses a camera with A.I. to inspect the packaging. The screen then shows Verified, Suspicious, or Unable to Verify. Suspicious medicines are kept in a separate compartment, and all records go to an online dashboard. Remember, a QR code alone cannot prove a medicine is genuine. Scan the QR code to learn more."
  }
];
