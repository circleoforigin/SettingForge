export const GAMEPLAY_EFFECTS_DEFINITION_ID =
  'gameplayEffects';

export interface GameplayEffectDefinition
{
  id: string;
  name: string;
  description: string;

  grantedEffects?: string[];

  mechanics?: GameplayMechanic[];
}

export interface GameplayMechanic
{
  operation: string;
  target: string;

  value?: number;

  requirements?: GameplayMechanicRequirement[];
}

export interface GameplayMechanicRequirement
{
  property: string;
  operator: 'equals' | 'notEquals';
  value: string | number | boolean;
}

export interface GameplayEffectSource
{
  type: string;
  id: string;
  name: string;
}

export interface ResolvedGameplayEffect
{
  definition: GameplayEffectDefinition;
  sources: GameplayEffectSource[];
}