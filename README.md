# Serverless Resume Builder (AWS S3 + API Gateway + Lambda Node.js 22.x + DynamoDB)

A full-stack serverless resume builder with a real-time split-screen editor, DynamoDB persistence, and vector Print-to-PDF export that keeps all GitHub, LinkedIn, portfolio, and email links clickable.

## Architecture
- **Frontend**: Static HTML/CSS/JS hosted on **Amazon S3** (Static Website Hosting)
- **API Layer**: **Amazon API Gateway** (REST API with Lambda Proxy integration & CORS)
- **Compute**: **AWS Lambda** (**Node.js 22.x**, zero external `npm` dependencies)
- **Database**: **Amazon DynamoDB** (On-demand table with `resumeId` partition key)

## Project Structure
```
├── backend/
│   ├── index.mjs        # Lambda handler (Node.js 22.x)
│   └── package.json
├── frontend/
│   ├── index.html       # Split editor + A4 live preview
│   ├── styles.css       # Resume styling + @media print rules
│   ├── config.js        # API Gateway Invoke URL configuration
│   ├── seed-data.js     # Sample starter template
│   └── app.js           # Form binding, preview renderer, REST API sync
└── .gitignore
```

## Setup Guide (AWS Console)

1. **DynamoDB**: Create a table (e.g. `YOUR_DYNAMODB_TABLE_NAME`) with Partition key `resumeId` (`String`).
2. **Lambda**: Create a **Node.js 22.x** function, paste `backend/index.mjs`, add environment variable `TABLE_NAME=YOUR_DYNAMODB_TABLE_NAME`, and attach a DynamoDB CRUD policy for your table ARN.
3. **API Gateway**: Create a **REST API**, add `/resumes` (`GET`, `POST`) and `/resumes/{resumeId}` (`GET`, `PUT`, `DELETE`) with **Lambda Proxy integration** and **CORS** enabled, then deploy to a stage (e.g. `prod`).
4. **S3 Frontend**: Set your API Gateway Invoke URL in `frontend/config.js`, upload the `frontend/` files to an S3 bucket, enable **Static website hosting**, and allow public `s3:GetObject` via bucket policy.
