import {
  type EnvironmentSettings,
  type EnvironmentState,
} from './EnvironmentSettings';
import type { WorldRulesetReference } from '../models/World';
import type {
  EnvironmentDefinitions,
  EnvironmentDefinitionOverrides,
} from './EnvironmentDefinitions';
import { resolveEffectiveEnvironmentDefinitions } from './EnvironmentDefinitionResolver';
import { hostEventBroker } from '../events/HostEventBroker';import { createInitialEnvironmentState } from './EnvironmentStateFactory';
import type { EnvironmentLocation } from './EnvironmentEvents';

type EnvironmentListener = (
  state: EnvironmentState | undefined,
  settings: EnvironmentSettings
) => void;

export type WeatherAuthority =
  | 'manual'
  | 'regions';

export type WeatherState = Omit<
  EnvironmentState,
  'seasonId'
>;

export type PartialWeatherState =
  Partial<Omit<WeatherState, 'wind'>> & {
    wind?: Partial<WeatherState['wind']>;
  };

const DEFAULT_ENVIRONMENT_SETTINGS: EnvironmentSettings = {
  displayFormat: '{season} · {temperature}',
};

export class EnvironmentService
{
  private settings: EnvironmentSettings =
    structuredClone(DEFAULT_ENVIRONMENT_SETTINGS);
  private location: EnvironmentLocation | undefined;
  private state: EnvironmentState | undefined;
  private definitions: EnvironmentDefinitions | undefined;
  private ruleset: WorldRulesetReference | undefined;
  private definitionOverrides: EnvironmentDefinitionOverrides = {};
  private listeners = new Set<EnvironmentListener>();
  private weatherAuthority: WeatherAuthority = 'manual';

  getWeatherAuthority(): WeatherAuthority
{
  return this.weatherAuthority;
}

setWeatherAuthority(authority: WeatherAuthority): void
{
  if (this.weatherAuthority === authority)
  {
    return;
  }

  this.weatherAuthority = authority;

  if (authority === 'manual' && this.state)
  {
    this.state = {
      ...this.state,

      precipitation: {
        typeId: this.state.precipitation.typeId,
      },
    };
  }

  this.notify();
}

getLocation(): EnvironmentLocation | undefined
{
  return this.location
    ? structuredClone(this.location)
    : undefined;
}

setLocation(
  location: EnvironmentLocation | undefined
): void
{
  if (
    JSON.stringify(this.location) ===
    JSON.stringify(location)
  )
  {
    return;
  }

  this.location = location
    ? structuredClone(location)
    : undefined;

  this.notify();
}

canEditWeather(): boolean
{
  return this.weatherAuthority === 'manual';
}

  getDefinitions(): EnvironmentDefinitions | undefined
  {
    return this.definitions
      ? structuredClone(this.definitions)
      : undefined;
  }

    getDefinitionOverrides():
    EnvironmentDefinitionOverrides
  {
    return structuredClone(
      this.definitionOverrides
    );
  }

  setDefinitionOverrides(
    overrides: EnvironmentDefinitionOverrides
  ): void
  {
    this.definitionOverrides = structuredClone(overrides);

    this.definitions =
      resolveEffectiveEnvironmentDefinitions(
        this.ruleset,
        this.definitionOverrides
      );

    this.notify();
    this.notifyDefinitionsChanged();
  }

  setRuleset(
    ruleset: WorldRulesetReference | undefined,
    overrides?: EnvironmentDefinitionOverrides
  ): void
  {
    this.ruleset = ruleset
      ? structuredClone(ruleset)
      : undefined;

    this.definitionOverrides = structuredClone(overrides ?? {});

    this.definitions =
      resolveEffectiveEnvironmentDefinitions(
        this.ruleset,
        this.definitionOverrides
      );

const defaults =
  createInitialEnvironmentState(
    this.definitions
  );

if (!this.state)
{
  this.state = defaults;
}
else
{
  const visibilityId =
    this.state.visibility?.typeId;

  const cloudCoverId =
    this.state.cloudCoverTypeId;

  this.state = {
    ...this.state,

    visibility: {
      typeId:
        visibilityId &&
        this.definitions.visibility.some(
          item => item.id === visibilityId
        )
          ? visibilityId
          : defaults.visibility.typeId,
    },

    cloudCoverTypeId:
      cloudCoverId &&
      this.definitions.cloudCover.some(
        item => item.id === cloudCoverId
      )
        ? cloudCoverId
        : defaults.cloudCoverTypeId,
  };
}

    this.notify();
    this.notifyDefinitionsChanged();
  }

  getSettings(): EnvironmentSettings
  {
    return structuredClone(this.settings);
  }

getState(): EnvironmentState | undefined
{
  return this.state
    ? structuredClone(this.state)
    : undefined;
}

restoreWorldState(
  settings?: EnvironmentSettings,
  state?: EnvironmentState
): void
{
  this.location = undefined;
this.settings = structuredClone(
  settings ?? DEFAULT_ENVIRONMENT_SETTINGS
);

if (!this.settings.displayFormat?.trim())
{
  this.settings.displayFormat =
    DEFAULT_ENVIRONMENT_SETTINGS.displayFormat;
}

if (state)
{
const saved = state as EnvironmentState & {
  specialWeatherTypeId?: string;
  storm?: {
    typeId?: string;
    severity?: number;
  };
};

  const restored = structuredClone(saved);

  const defaults = this.definitions
    ? createInitialEnvironmentState(this.definitions)
    : undefined;

  this.state = {
    seasonId: restored.seasonId,
    temperature: restored.temperature,
    visibility: {
        typeId:
            restored.visibility?.typeId ??
            defaults?.visibility.typeId ??
            '',
        },
    cloudCoverTypeId:
        restored.cloudCoverTypeId ??
        defaults?.cloudCoverTypeId ??
        '',
    precipitation: {
      typeId: restored.precipitation.typeId,
      precipitationTypeId:
        restored.precipitation.precipitationTypeId,
    },
specialWeatherTypeIds:
  restored.specialWeatherTypeIds ??
  [
    restored.specialWeatherTypeId ??
    restored.storm?.typeId ??
    'none',
  ].filter(id => id !== 'none'),
    wind: restored.wind,
  };
}
else
{
  this.state = undefined;
}

  this.notify();
  this.notifyDefinitionsChanged();
}

  setSettings(settings: EnvironmentSettings): void
  {
    this.settings = structuredClone(settings);
    this.notify();
  }

setState(state: EnvironmentState): void
{
  if (!this.canEditWeather())
  {
    return;
  }

  this.state = structuredClone(state);
  this.notify();
}

private isValidWeather(weather: WeatherState): boolean
{
  const definitions = this.definitions;

  if (!definitions || !weather)
  {
    return false;
  }

  return (
    Number.isFinite(weather.temperature) &&

    definitions.visibility.some(
      item => item.id === weather.visibility?.typeId
    ) &&

    definitions.cloudCover.some(
      item => item.id === weather.cloudCoverTypeId
    ) &&

    definitions.precipitation.some(
      item => item.id === weather.precipitation?.typeId
    ) &&

    (
      weather.precipitation.precipitationTypeId === undefined ||

      weather.precipitation.precipitationTypeId === 'rain' ||

      weather.precipitation.precipitationTypeId === 'snow' ||

      definitions.precipitationReplacements?.some(
        item =>
          item.id === weather.precipitation.precipitationTypeId
      ) === true
    ) &&

    Number.isFinite(weather.wind?.speed) &&
      weather.wind.speed >= 0 &&

    definitions.windDirections.some(
      option => option.degrees === weather.wind?.direction
    ) &&

    Array.isArray(weather.specialWeatherTypeIds) &&
      weather.specialWeatherTypeIds.every(
      id => typeof id === 'string'
    )
  );
}

setRegionsWeather(weather: PartialWeatherState): void
{
  if (
    this.weatherAuthority !== 'regions' ||
    !this.state ||
    !weather
  )
  {
    return;
  }

  const nextState: EnvironmentState = {
    ...this.state,
    ...structuredClone(weather),

    wind: {
      ...this.state.wind,
      ...weather.wind,
    },

    seasonId: this.state.seasonId,
  };

  if (!this.isValidWeather(nextState))
  {
    return;
  }

  if (
    JSON.stringify(this.state) ===
    JSON.stringify(nextState)
  )
  {
    return;
  }

  this.state = nextState;
  this.notify();
}

setActiveSeason(seasonId: string): void
{
  if (!this.state)
  {
    return;
  }

  if (
    this.state.seasonId === seasonId
  )
  {
    return;
  }

  this.state = {
    ...this.state,
    seasonId,
  };

  this.notify();
  this.notifyDefinitionsChanged();
}

  subscribe(listener: EnvironmentListener): () => void
  {
    this.listeners.add(listener);

    return () =>
    {
      this.listeners.delete(listener);
    };
  }

private notify(): void
{
  for (const listener of this.listeners)
  {
    listener(
      this.getState(),
      this.getSettings()
    );
  }
}

private notifyDefinitionsChanged(): void
{
  hostEventBroker.broadcast(
    'Environment.DefinitionsChanged',
    {
      definitions: this.getDefinitions(),

      overrides: this.getDefinitionOverrides(),

      seasonId: this.state?.seasonId,
    }
  );
}
}

export const environmentService = new EnvironmentService();

hostEventBroker.registerRequestHandler(
  'Environment.GetDefinitions',
  async () =>
  {
    return {
      definitions:
        environmentService.getDefinitions(),

      overrides:
        environmentService.getDefinitionOverrides(),

      seasonId:
        environmentService.getState()?.seasonId,
    };
  }
);