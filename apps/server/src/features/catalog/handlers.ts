import { Api } from '@repo/api';
import { HttpApiBuilder } from 'effect/http-api';
import { apiErrorsOnly } from '../../http/api-errors.ts';
import {
  addSkillResource,
  createAttribute,
  createSkill,
  removeSkillResource,
  updateAttribute,
  updateSkill,
} from './use-cases.ts';
import {
  buildAttributeDetail,
  buildCatalogInsights,
  buildSkillDetail,
  listPlanBlueprints,
  searchAttributes,
  searchSkills,
  searchTemplates,
} from './views.ts';

export const CatalogHandlers = HttpApiBuilder.group(Api, 'catalog', (handlers) =>
  handlers
    .handle('skills', ({ query }) => searchSkills(query).pipe(apiErrorsOnly))
    .handle('insights', () => buildCatalogInsights().pipe(apiErrorsOnly))
    .handle('skill', ({ params }) => buildSkillDetail(params.slug).pipe(apiErrorsOnly))
    .handle('createSkill', ({ payload }) => createSkill(payload).pipe(apiErrorsOnly))
    .handle('updateSkill', ({ params, payload }) =>
      updateSkill(params.id, payload).pipe(apiErrorsOnly),
    )
    .handle('addResource', ({ params, payload }) =>
      addSkillResource(params.id, payload).pipe(apiErrorsOnly),
    )
    .handle('removeResource', ({ params }) =>
      removeSkillResource(params.id, params.resourceId).pipe(apiErrorsOnly),
    )
    .handle('attributes', ({ query }) => searchAttributes(query).pipe(apiErrorsOnly))
    .handle('attribute', ({ params }) => buildAttributeDetail(params.slug).pipe(apiErrorsOnly))
    .handle('createAttribute', ({ payload }) => createAttribute(payload).pipe(apiErrorsOnly))
    .handle('updateAttribute', ({ params, payload }) =>
      updateAttribute(params.id, payload).pipe(apiErrorsOnly),
    )
    .handle('planBlueprints', () => listPlanBlueprints().pipe(apiErrorsOnly))
    .handle('templates', ({ query }) => searchTemplates(query).pipe(apiErrorsOnly)),
);
