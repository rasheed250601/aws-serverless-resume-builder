window.DEFAULT_RESUME_DATA = {
  resumeId: "sample-default",
  title: "Cloud Solutions Engineer",
  personal: {
    fullName: "JOHN DOE",
    credential: "B.TECH CS",
    jobTitle: "Cloud Solutions Engineer",
    email: "john.doe@example.com",
    phone: "+1 555-010-2030",
    dob: "01/01/1999",
    location: "New York, USA",
    linkedinUrl: "https://linkedin.com/in/johndoe",
    githubUrl: "https://github.com/23432/",
    portfolioUrl: "https://johndoe.dev",
  },
  summary:
    "Cloud Solutions Engineer with 2+ years of experience building serverless applications using AWS Lambda, API Gateway, DynamoDB, and Amazon S3. Skilled in JavaScript, Node.js, REST APIs, and scalable cloud architectures.",
  skills: [
    {
      id: "sk_1",
      category: "Cloud & AWS",
      items: "Lambda | API Gateway | S3 | CloudFront | DynamoDB | EC2 | IAM",
    },
    {
      id: "sk_2",
      category: "Languages & Web",
      items: "JavaScript | Node.js | REST APIs | HTML | CSS | JSON",
    },
  ],
  experience: [
    {
      id: "exp_1",
      role: "Cloud Associate",
      company: "Example Tech Corp",
      startDate: "Jan 2024",
      endDate: "Present",
      location: "New York, USA",
      description:
        "Designed and deployed serverless REST APIs using AWS Lambda (Node.js 22.x), API Gateway, and DynamoDB. Built static web dashboards hosted on Amazon S3 with automated data synchronization.",
    },
  ],
  projects: [
    {
      id: "proj_1",
      title: "Serverless Resume Builder | AWS S3 · API Gateway · Lambda · DynamoDB",
      startDate: "2026-01-01",
      endDate: "2026-02-01",
      description:
        "Full-stack serverless resume builder with real-time live preview, DynamoDB persistence, and vector Print-to-PDF export with clickable GitHub and portfolio links.",
      githubUrl: "https://github.com/johndoe/serverless-resume-builder",
      liveUrl: "",
    },
  ],
  education: [
    {
      id: "edu_1",
      degree: "B.TECH",
      institution: "State Institute of Technology",
      field: "Computer Science",
      year: "2023",
      location: "New York, USA",
    },
  ],
  certifications: [
    {
      id: "cert_1",
      name: "AWS Certified Cloud Practitioner",
      issuer: "Amazon Web Services",
    },
  ],
  languages: [
    { id: "lang_1", name: "English", level: "Native" },
    { id: "lang_2", name: "Spanish", level: "Basic" },
  ],
  awards: [{ id: "awd_1", text: "First Place - Cloud Hackathon 2023" }],
};

window.EMPTY_RESUME_DATA = {
  resumeId: "",
  title: "New Resume",
  personal: {
    fullName: "",
    credential: "",
    jobTitle: "",
    email: "",
    phone: "",
    dob: "",
    location: "",
    linkedinUrl: "",
    githubUrl: "",
    portfolioUrl: "",
  },
  summary: "",
  skills: [],
  experience: [],
  projects: [],
  education: [],
  certifications: [],
  languages: [],
  awards: [],
};
