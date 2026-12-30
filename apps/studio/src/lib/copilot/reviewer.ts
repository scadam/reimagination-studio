import { readSettings } from '../data';
import { githubToken } from '../github';
import type { User } from '../identity/session';
import { defaultModel, listModels } from './client';

/** Whether a model is one of Anthropic's Opus family. */
export const isOpus = (model: string) => /opus/i.test(model);
/** A model's family, so an automatic review comes from another one: its blind spots are not the author's. */
export const familyOf = (model: string) => (/claude|opus|sonnet|haiku/i.test(model) ? 'anthropic' : /gpt|o\d|codex/i.test(model) ? 'openai' : /gemini/i.test(model) ? 'google' : model.split(/[-.]/)[0]);

/**
 * The model that reviews another model's work, from Settings → Reviewer: the model chosen (always), none (never: undefined), or automatic (the
 * default), a model of another family than the author's. With `skipOpus`, automatic leaves Claude Opus's work unreviewed (the forge's rule).
 */
export async function chooseReviewer(user: User, authorModel: string, options: { skipOpus?: boolean } = {}): Promise<string | undefined> {
  const settings = await readSettings(user);
  const choice = settings.reviewerModel;
  if (choice === null) return undefined;
  const automatic = choice === undefined || choice === 'auto';
  if (automatic && options.skipOpus && isOpus(authorModel)) return undefined;
  const models = await listModels(await githubToken(user));
  if (!automatic && models.some((m) => m.id === choice)) return choice;
  const others = models.filter((m) => m.id !== authorModel);
  const crossFamily = others.filter((m) => familyOf(m.id) !== familyOf(authorModel));
  return defaultModel(crossFamily.length ? crossFamily : others, 'reviewer');
}
