import { handleApiRequest } from '../server/index.js';

export default async function handler(req, res) {
  return handleApiRequest(req, res);
}
