import type {
  GameplayEffectDefinition,
  GameplayEffectSource,
  ResolvedGameplayEffect,
} from './GameplayEffectDefinition';

import type {
  GameplayEffectBinding,
} from './GameplayEffectBinding';

import type {
  EnvironmentConditionContext,
} from '../simulation/EnvironmentConditionContext';

import {
  evaluateEnvironmentRequirement,
} from '../simulation/EnvironmentConditionEvaluator';

export function resolveGameplayEffects(
  definitions: readonly GameplayEffectDefinition[],
  bindings: readonly GameplayEffectBinding[],
  context: EnvironmentConditionContext
): ResolvedGameplayEffect[]
{
  const definitionsById = new Map(
    definitions.map(
      definition => [
        definition.id,
        definition,
      ]
    )
  );

  const resolved = new Map<
    string,
    ResolvedGameplayEffect
  >();

  function resolveEffect(
    effectId: string,
    source: GameplayEffectSource,
    visited: Set<string>
  ): void
  {
    if (visited.has(effectId))
    {
      return;
    }

    const definition =
      definitionsById.get(effectId);

    if (!definition)
    {
      return;
    }

    visited.add(effectId);

    let effect = resolved.get(effectId);

    if (!effect)
    {
      effect = {
        definition,
        sources: [],
      };

      resolved.set(effectId, effect);
    }

    const existingSource =
      effect.sources.some(
        item =>
          item.type === source.type &&
          item.id === source.id
      );

    if (!existingSource)
    {
      effect.sources.push(source);
    }

    for (
      const grantedEffectId of
        definition.grantedEffects ?? []
    )
    {
      resolveEffect(
        grantedEffectId,
        source,
        visited
      );
    }
  }

  for (const binding of bindings)
  {
    const active =
      binding.requirements.every(
        requirement =>
          evaluateEnvironmentRequirement(
            requirement,
            context
          )
      );

    if (!active)
    {
      continue;
    }

    for (const effectId of binding.effectIds)
    {
      const definition =
        definitionsById.get(effectId);

      if (!definition)
      {
        continue;
      }

      resolveEffect(
        effectId,
        {
          type: 'environment',
          id: binding.id,
          name: definition.name,
        },
        new Set<string>()
      );
    }
  }

  return Array.from(resolved.values());
}