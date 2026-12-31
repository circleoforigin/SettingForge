import { rulesetRegistry } from '../rules/RulesetRegistry';
import type { WorldRulesetReference } from '../models/World';
import { ENVIRONMENT_DEFINITION_ID } from './EnvironmentDefinitions';
import type {
  EnvironmentDefinitions,
  EnvironmentDefinitionOverrides,
} from './EnvironmentDefinitions';
import { createDefaultEnvironmentDefinitions } from './EnvironmentDefaults';

export function resolveEnvironmentDefinitions(
  ruleset: WorldRulesetReference | undefined
): EnvironmentDefinitions | undefined
{
  if (!ruleset)
  {
    return undefined;
  }

  return rulesetRegistry.getDefinition<EnvironmentDefinitions>(
    ruleset.rulesetId,
    ruleset.version,
    ENVIRONMENT_DEFINITION_ID
  );
}

function applyDefinitionOverrides<
  T extends { id: string }
>(
  definitions: T[],
  overrides?: Partial<T>[]
): T[]
{
  return definitions.map(definition =>
  {
    const override = overrides?.find(
      item => item.id === definition.id
    );

    return override
      ? { ...definition, ...override }
      : definition;
  });
}

function mergeRulesetDefinitions<
  T extends { id: string }
>(
  defaults: T[],
  rulesetDefinitions?: T[]
): T[]
{
  const merged = structuredClone(defaults);

  if (!rulesetDefinitions)
  {
    return merged;
  }

  for (const definition of rulesetDefinitions)
  {
    const index = merged.findIndex(
      item => item.id === definition.id
    );

    if (index >= 0)
    {
      merged[index] = {
        ...merged[index],
        ...definition,
      };
    }
    else
    {
      merged.push(structuredClone(definition));
    }
  }

  return merged;
}

export function resolveEffectiveEnvironmentDefinitions(
  ruleset: WorldRulesetReference | undefined,
  overrides?: EnvironmentDefinitionOverrides
): EnvironmentDefinitions
{
  const defaults = createDefaultEnvironmentDefinitions();

  const rulesetDefinitions = resolveEnvironmentDefinitions(ruleset);

  const definitions: EnvironmentDefinitions = {
    ...defaults,
    ...structuredClone(rulesetDefinitions ?? {}),

    seasons: mergeRulesetDefinitions(
      defaults.seasons,
      rulesetDefinitions?.seasons
    ),

    visibility: mergeRulesetDefinitions(
      defaults.visibility,
      rulesetDefinitions?.visibility
    ),

    cloudCover: mergeRulesetDefinitions(
      defaults.cloudCover,
      rulesetDefinitions?.cloudCover
    ),

    precipitation: mergeRulesetDefinitions(
      defaults.precipitation,
      rulesetDefinitions?.precipitation
    ),

    precipitationReplacements: mergeRulesetDefinitions(
      defaults.precipitationReplacements ?? [],
      rulesetDefinitions?.precipitationReplacements
    ),

    windStrength: mergeRulesetDefinitions(
      defaults.windStrength,
      rulesetDefinitions?.windStrength
    ),

    windDirections: mergeRulesetDefinitions(
      defaults.windDirections,
      rulesetDefinitions?.windDirections
    ),

    specialWeather: mergeRulesetDefinitions(
      defaults.specialWeather,
      rulesetDefinitions?.specialWeather
    ),

    temperature: {
      ...defaults.temperature,
      ...rulesetDefinitions?.temperature,
    },

    generation: {
      ...defaults.generation!,
      ...rulesetDefinitions?.generation,
    },
  };

  return {
    ...definitions,

    seasons: applyDefinitionOverrides(
      definitions.seasons,
      overrides?.seasons
    ),

    temperature: {
      ...definitions.temperature,
      ...overrides?.temperature,
    },

    visibility:
      overrides?.replacements?.visibility ??
      applyDefinitionOverrides(
        definitions.visibility,
        overrides?.visibility
      ),

    cloudCover:
      overrides?.replacements?.cloudCover ??
      applyDefinitionOverrides(
        definitions.cloudCover,
        overrides?.cloudCover
      ),

    precipitation:
      overrides?.replacements?.precipitation ??
      applyDefinitionOverrides(
        definitions.precipitation,
        overrides?.precipitation
      ),

    precipitationReplacements:
      overrides?.replacements?.precipitationReplacements ??
      applyDefinitionOverrides(
        definitions.precipitationReplacements ?? [],
        overrides?.precipitationReplacements
      ),

    windStrength:
      overrides?.replacements?.windStrength ??
      applyDefinitionOverrides(
        definitions.windStrength,
        overrides?.windStrength
      ),

    windDirections:
      overrides?.replacements?.windDirections ??
      applyDefinitionOverrides(
        definitions.windDirections,
        overrides?.windDirections
      ),

    specialWeather:
      overrides?.replacements?.specialWeather ??
      applyDefinitionOverrides(
        definitions.specialWeather,
        overrides?.specialWeather
      ),

    generation: {
      ...definitions.generation!,
      ...overrides?.generation,
    },
  };
}