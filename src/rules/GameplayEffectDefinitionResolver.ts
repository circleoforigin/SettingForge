import { rulesetRegistry } from './RulesetRegistry';

import type {
  WorldRulesetReference,
} from '../models/World';

import {
  GAMEPLAY_EFFECTS_DEFINITION_ID,
  type GameplayEffectDefinition,
} from './GameplayEffectDefinition';

import {
  GAMEPLAY_EFFECT_BINDINGS_DEFINITION_ID,
  type GameplayEffectBinding,
} from './GameplayEffectBinding';

export interface GameplayEffectLibrary
{
  definitions: GameplayEffectDefinition[];

  bindings: GameplayEffectBinding[];
}

export function resolveGameplayEffectLibrary(
  ruleset: WorldRulesetReference | undefined
): GameplayEffectLibrary
{
  if (!ruleset)
  {
    return {
      definitions: [],
      bindings: [],
    };
  }

  return {
    definitions:
      rulesetRegistry.getDefinition<
        GameplayEffectDefinition[]
      >(
        ruleset.rulesetId,
        ruleset.version,
        GAMEPLAY_EFFECTS_DEFINITION_ID
      ) ?? [],

    bindings:
      rulesetRegistry.getDefinition<
        GameplayEffectBinding[]
      >(
        ruleset.rulesetId,
        ruleset.version,
        GAMEPLAY_EFFECT_BINDINGS_DEFINITION_ID
      ) ?? [],
  };
}