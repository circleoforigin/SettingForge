import type {
  WorldRulesetReference,
} from '../models/World';

import type {
  EnvironmentConditionContext,
} from '../simulation/EnvironmentConditionContext';

import {
  resolveGameplayEffectLibrary,
  type GameplayEffectLibrary,
} from '../rules/GameplayEffectDefinitionResolver';

import {
  resolveGameplayEffects,
} from '../rules/GameplayEffectResolver';

import type {
  ConditionsLocation,
  ConditionsSnapshot,
  ConditionsChangeType,
  ConditionsChangeListener,
} from './ConditionsSnapshot';

export class ConditionsService
{
  private library: GameplayEffectLibrary = {
    definitions: [],
    bindings: [],
  };

  private readonly monitoredSubjects =
    new Map<string, number>();

  private readonly snapshots =
    new Map<string, ConditionsSnapshot>();

  private readonly listeners =
    new Set<ConditionsChangeListener>();

  setRuleset(
    ruleset: WorldRulesetReference | undefined
  ): void
  {
    this.library =
      resolveGameplayEffectLibrary(ruleset);

    for (
      const snapshot of
        Array.from(this.snapshots.values())
    )
    {
      this.updateSubject(
        snapshot.subjectId,
        snapshot.conditions,
        snapshot.location
      );
    }
  }

  monitorSubject(
    subjectId: string
  ): () => void
  {
    const count =
      this.monitoredSubjects.get(subjectId) ?? 0;

    this.monitoredSubjects.set(
      subjectId,
      count + 1
    );

    let released = false;

    return () =>
    {
      if (released)
      {
        return;
      }

      released = true;

      const remaining =
        (this.monitoredSubjects.get(subjectId) ?? 0) - 1;

      if (remaining <= 0)
      {
        this.monitoredSubjects.delete(subjectId);
        this.snapshots.delete(subjectId);
      }
      else
      {
        this.monitoredSubjects.set(
          subjectId,
          remaining
        );
      }
    };
  }

  isMonitored(
    subjectId: string
  ): boolean
  {
    return this.monitoredSubjects.has(subjectId);
  }

  getMonitoredSubjectIds(): string[]
  {
    return Array.from(
      this.monitoredSubjects.keys()
    );
  }

  getSnapshot(
    subjectId: string
  ): ConditionsSnapshot | null
  {
    const snapshot =
      this.snapshots.get(subjectId);

    return snapshot
      ? structuredClone(snapshot)
      : null;
  }

  updateSubject(
    subjectId: string,
    conditions: EnvironmentConditionContext,
    location: ConditionsLocation | null = null
  ): void
  {
    if (!this.isMonitored(subjectId))
    {
      return;
    }

    const previous =
      this.snapshots.get(subjectId) ?? null;

    const effects =
      resolveGameplayEffects(
        this.library.definitions,
        this.library.bindings,
        conditions
      );

    const current: ConditionsSnapshot =
      structuredClone({
        subjectId,
        location,
        conditions,
        effects,
      });

    const conditionsChanged =
      !previous ||
      !this.areEqual(
        previous.conditions,
        current.conditions
      ) ||
      !this.areEqual(
        previous.location,
        current.location
      );

    const effectsChanged =
      !previous ||
      !this.areEqual(
        previous.effects,
        current.effects
      );

    if (!conditionsChanged && !effectsChanged)
    {
      return;
    }

    this.snapshots.set(
      subjectId,
      current
    );

    if (conditionsChanged)
    {
      this.notify(
        'conditionsChanged',
        previous,
        current
      );
    }

    if (effectsChanged)
    {
      this.notify(
        'effectsChanged',
        previous,
        current
      );
    }
  }

  subscribe(
    listener: ConditionsChangeListener
  ): () => void
  {
    this.listeners.add(listener);

    return () =>
    {
      this.listeners.delete(listener);
    };
  }

  private areEqual(
    left: unknown,
    right: unknown
  ): boolean
  {
    return JSON.stringify(left) ===
      JSON.stringify(right);
  }

  private notify(
    type: ConditionsChangeType,
    previous: ConditionsSnapshot | null,
    current: ConditionsSnapshot
  ): void
  {
    for (
      const listener of
        Array.from(this.listeners)
    )
    {
      listener(
        structuredClone({
          type,
          subjectId: current.subjectId,
          previous,
          current,
        })
      );
    }
  }
}

export const conditionsService =
  new ConditionsService();