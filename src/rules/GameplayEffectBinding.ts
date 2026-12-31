import type {
  EnvironmentConditionRequirement,
} from '../simulation/EnvironmentDefinitions';

export const GAMEPLAY_EFFECT_BINDINGS_DEFINITION_ID =
  'gameplayEffectBindings';

export interface GameplayEffectBinding
{
  id: string;

  requirements: EnvironmentConditionRequirement[];

  effectIds: string[];
}