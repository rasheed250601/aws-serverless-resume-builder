import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  ScanCommand,
  DeleteCommand,
} from "@aws-sdk/lib-dynamodb";
import crypto from "node:crypto";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true },
});

// Configure via Lambda Environment Variable: TABLE_NAME
const TABLE_NAME = process.env.TABLE_NAME || "YOUR_DYNAMODB_TABLE_NAME";

const CORS_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
};

function response(statusCode, body) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body),
  };
}

function parseBody(event) {
  if (!event.body) return {};
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString("utf8")
      : event.body;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function sanitizeResumePayload(data, resumeId) {
  const now = new Date().toISOString();
  return {
    resumeId,
    title: String(data.title || data.personal?.fullName || "Untitled Resume").trim(),
    personal: {
      fullName: data.personal?.fullName || "",
      credential: data.personal?.credential || "",
      jobTitle: data.personal?.jobTitle || "",
      email: data.personal?.email || "",
      phone: data.personal?.phone || "",
      dob: data.personal?.dob || "",
      location: data.personal?.location || "",
      linkedinUrl: data.personal?.linkedinUrl || "",
      githubUrl: data.personal?.githubUrl || "",
      portfolioUrl: data.personal?.portfolioUrl || "",
    },
    summary: data.summary || "",
    skills: Array.isArray(data.skills) ? data.skills : [],
    experience: Array.isArray(data.experience) ? data.experience : [],
    projects: Array.isArray(data.projects) ? data.projects : [],
    education: Array.isArray(data.education) ? data.education : [],
    certifications: Array.isArray(data.certifications) ? data.certifications : [],
    languages: Array.isArray(data.languages) ? data.languages : [],
    awards: Array.isArray(data.awards) ? data.awards : [],
    createdAt: data.createdAt || now,
    updatedAt: now,
  };
}

export const handler = async (event) => {
  const method = event.httpMethod || event.requestContext?.http?.method || "GET";
  const path = event.resource || event.path || "/";
  const pathParams = event.pathParameters || {};

  if (method === "OPTIONS") {
    return response(200, { ok: true });
  }

  try {
    // GET /resumes -> list all resumes
    if (method === "GET" && !pathParams.resumeId) {
      const result = await docClient.send(
        new ScanCommand({
          TableName: TABLE_NAME,
          ProjectionExpression: "resumeId, title, personal.fullName, personal.jobTitle, updatedAt, createdAt",
        })
      );
      const items = (result.Items || []).sort((a, b) =>
        (b.updatedAt || "").localeCompare(a.updatedAt || "")
      );
      return response(200, { resumes: items });
    }

    // GET /resumes/{resumeId} -> get single resume
    if (method === "GET" && pathParams.resumeId) {
      const resumeId = decodeURIComponent(pathParams.resumeId);
      const result = await docClient.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { resumeId },
        })
      );
      if (!result.Item) {
        return response(404, { error: "Resume not found", resumeId });
      }
      return response(200, { resume: result.Item });
    }

    // POST /resumes -> create a new resume
    if (method === "POST") {
      const body = parseBody(event);
      if (body === null) {
        return response(400, { error: "Invalid JSON body" });
      }
      const resumeId =
        (body.resumeId && String(body.resumeId).trim()) ||
        `res_${crypto.randomUUID().slice(0, 8)}`;
      const item = sanitizeResumePayload(body, resumeId);

      await docClient.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: item,
        })
      );
      return response(201, { message: "Resume created", resume: item });
    }

    // PUT /resumes/{resumeId} -> update or upsert resume
    if (method === "PUT" && pathParams.resumeId) {
      const resumeId = decodeURIComponent(pathParams.resumeId);
      const body = parseBody(event);
      if (body === null) {
        return response(400, { error: "Invalid JSON body" });
      }

      const existing = await docClient.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { resumeId },
          ProjectionExpression: "createdAt",
        })
      );

      const item = sanitizeResumePayload(
        { ...body, createdAt: existing.Item?.createdAt || body.createdAt },
        resumeId
      );

      await docClient.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: item,
        })
      );
      return response(200, { message: "Resume saved", resume: item });
    }

    // DELETE /resumes/{resumeId} -> delete resume
    if (method === "DELETE" && pathParams.resumeId) {
      const resumeId = decodeURIComponent(pathParams.resumeId);
      await docClient.send(
        new DeleteCommand({
          TableName: TABLE_NAME,
          Key: { resumeId },
        })
      );
      return response(200, { message: "Resume deleted", resumeId });
    }

    return response(404, { error: `Unsupported route: ${method} ${path}` });
  } catch (err) {
    console.error("Lambda error:", err);
    return response(500, {
      error: "Internal server error",
      details: err.message,
    });
  }
};
