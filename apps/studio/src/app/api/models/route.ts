import { defaultModel, listModels } from '@/lib/copilot/client';
import { githubToken } from '@/lib/github';
import { api } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/models: the models the person's GitHub Copilot offers (reasoning efforts, prompt window, vision) and the default author and
 * reviewer, for Settings. Any signed-in, admitted person (api()), through their own GitHub connection: a 428 until it is connected.
 */
export const GET = api(async (user) => {
  const models = await listModels(await githubToken(user));
  return {
    models: models.map((m) => ({ id: m.id, name: m.name, efforts: m.efforts, promptTokens: m.promptTokens, vision: m.vision })),
    defaults: { author: defaultModel(models), reviewer: defaultModel(models, 'reviewer') },
  };
});
