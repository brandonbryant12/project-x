import { AttributeCategory, AttributeId, SkillDomain, SkillId } from '@repo/domain';
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import { Authenticated } from '../auth.ts';
import { Conflict, Forbidden, NotFound, Unprocessable } from '../errors.ts';
import {
  AddSkillResourceInput,
  AttributeCard,
  AttributeDetail,
  AuthorAttributeInput,
  AuthorSkillInput,
  CatalogInsights,
  PlanBlueprint,
  SkillCard,
  SkillDetail,
  TemplateCard,
  UpdateAttributeInput,
  UpdateSkillInput,
} from '../models/index.ts';

export class CatalogGroup extends HttpApiGroup.make('catalog')
  .add(
    HttpApiEndpoint.get('skills', '/skills', {
      query: { q: Schema.optional(Schema.String), domain: Schema.optional(SkillDomain) },
      success: Schema.Array(SkillCard),
    }),
    HttpApiEndpoint.get('insights', '/insights', {
      success: CatalogInsights,
    }),
    HttpApiEndpoint.get('skill', '/skills/:slug', {
      params: { slug: Schema.String },
      success: SkillDetail,
      error: NotFound,
    }),
    HttpApiEndpoint.post('createSkill', '/skills', {
      payload: AuthorSkillInput,
      success: SkillDetail,
      error: [Forbidden, Conflict, Unprocessable],
    }),
    HttpApiEndpoint.patch('updateSkill', '/skills/:id', {
      params: { id: SkillId },
      payload: UpdateSkillInput,
      success: SkillDetail,
      error: [Forbidden, NotFound, Unprocessable],
    }),
    HttpApiEndpoint.post('addResource', '/skills/:id/resources', {
      params: { id: SkillId },
      payload: AddSkillResourceInput,
      success: SkillDetail,
      error: [Forbidden, NotFound, Unprocessable],
    }),
    HttpApiEndpoint.delete('removeResource', '/skills/:id/resources/:resourceId', {
      params: { id: SkillId, resourceId: Schema.String },
      success: SkillDetail,
      error: [Forbidden, NotFound],
    }),
    HttpApiEndpoint.get('attributes', '/attributes', {
      query: {
        q: Schema.optional(Schema.String),
        category: Schema.optional(AttributeCategory),
      },
      success: Schema.Array(AttributeCard),
    }),
    HttpApiEndpoint.get('attribute', '/attributes/:slug', {
      params: { slug: Schema.String },
      success: AttributeDetail,
      error: NotFound,
    }),
    HttpApiEndpoint.post('createAttribute', '/attributes', {
      payload: AuthorAttributeInput,
      success: AttributeDetail,
      error: [Forbidden, Conflict, Unprocessable],
    }),
    HttpApiEndpoint.patch('updateAttribute', '/attributes/:id', {
      params: { id: AttributeId },
      payload: UpdateAttributeInput,
      success: AttributeDetail,
      error: [Forbidden, NotFound, Unprocessable],
    }),
    HttpApiEndpoint.get('planBlueprints', '/plan-blueprints', {
      success: Schema.Array(PlanBlueprint),
    }),
    HttpApiEndpoint.get('templates', '/activity-templates', {
      query: { q: Schema.optional(Schema.String) },
      success: Schema.Array(TemplateCard),
    }),
  )
  .middleware(Authenticated)
  .prefix('/catalog') {}
