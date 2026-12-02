import { apiJson } from '../server/api-json.mjs';

export default {
  fetch(request) {
    if (request.method !== 'GET') return apiJson(405, { error: 'GET 요청을 사용해 주세요.' }, { Allow: 'GET' });
    return apiJson(200, { configured: Boolean(process.env.OPENAI_API_KEY?.trim()) });
  },
};
