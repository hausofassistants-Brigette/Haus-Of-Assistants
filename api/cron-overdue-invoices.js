export default function handler(_request, response) {
  return response.status(403).json({ error: "External email and production invoice endpoints are disabled in this beta." });
}
