import type { EnvironmentConditionContext } from '../simulation/EnvironmentConditionContext';
import type { ResolvedGameplayEffect } from '../rules/GameplayEffectDefinition';

export interface ConditionsLocation
{
  mapId?: string;
  mapName?: string;

  areaId?: string;
  areaName?: string;
}

export interface ConditionsSnapshot
{
  subjectId: string;

  location: ConditionsLocation | null;

  conditions: EnvironmentConditionContext;

  effects: ResolvedGameplayEffect[];
}

export type ConditionsChangeType =
  | 'conditionsChanged'
  | 'effectsChanged';

export interface ConditionsChangeEvent
{
  type: ConditionsChangeType;

  subjectId: string;

  previous: ConditionsSnapshot | null;

  current: ConditionsSnapshot;
}

export type ConditionsChangeListener =
  (event: ConditionsChangeEvent) => void;