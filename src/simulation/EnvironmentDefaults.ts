import type { EnvironmentDefinitions } from './EnvironmentDefinitions';

export const DEFAULT_ENVIRONMENT_DEFINITIONS:
  EnvironmentDefinitions = {
    seasons: [
      {
        id: 'winter',
        name: 'Winter',
        lowTemperature: 10,
        highTemperature: 50,
      },
      {
        id: 'spring',
        name: 'Spring',
        lowTemperature: 50,
        highTemperature: 70,
      },
      {
        id: 'summer',
        name: 'Summer',
        lowTemperature: 70,
        highTemperature: 95,
      },
      {
        id: 'autumn',
        name: 'Autumn',
        lowTemperature: 50,
        highTemperature: 70,
      },
    ],
    temperature: {
      unit: 'fahrenheit',
      rainSnowThreshold: 30,
    },
    visibility: [
      {
        id: 'clear',
        name: 'Clear',
        generationWeight: 80,
      },
      {
        id: 'haze',
        name: 'Haze',
        generationWeight: 20,
      },
    ],
    cloudCover: [
      {
        id: 'clear-skies',
        name: 'Clear Skies',
        generationWeight: 45,
      },
      {
        id: 'partly-cloudy',
        name: 'Partly Cloudy',
        generationWeight: 35,
      },
      {
        id: 'overcast',
        name: 'Overcast',
        generationWeight: 20,
      },
    ],
    precipitation: [
  {
    id: 'dry',
    name: 'Dry',
    generationWeight: 82,
  },
  {
    id: 'light',
    name: 'Light {type}',
    generationWeight: 12,
  },
  {
    id: 'heavy',
    name: 'Heavy {type}',
    generationWeight: 6,
  },
],
    windStrength: [
      {
        id: 'light',
        name: 'Light',
        minimumSpeed: 0,
        maximumSpeed: 10,
        generationWeight: 65,
      },
      {
        id: 'moderate',
        name: 'Moderate',
        minimumSpeed: 11,
        maximumSpeed: 20,
        generationWeight: 27,
      },
      {
        id: 'strong',
        name: 'Strong',
        minimumSpeed: 21,
        maximumSpeed: 30,
        generationWeight: 7,
      },
      {
        id: 'severe',
        name: 'Severe',
        minimumSpeed: 31,
        maximumSpeed: 50,
        generationWeight: 1,
      },
    ],
    windDirections: [
      {
        id: 'n',
        name: 'N',
        degrees: 0,
      },
      {
        id: 'ne',
        name: 'NE',
        degrees: 45,
      },
      {
        id: 'e',
        name: 'E',
        degrees: 90,
      },
      {
        id: 'se',
        name: 'SE',
        degrees: 135,
      },
      {
        id: 's',
        name: 'S',
        degrees: 180,
      },
      {
        id: 'sw',
        name: 'SW',
        degrees: 225,
      },
      {
        id: 'w',
        name: 'W',
        degrees: 270,
      },
      {
        id: 'nw',
        name: 'NW',
        degrees: 315,
      },
    ],
    specialWeather: [
  {
    id: 'extremeCold',
    name: 'Extreme Cold',
    description: 'Dangerously low temperatures.',
    overlayMode: 'temperature',
    appearance: {
      symbol: 'builtin:skull',
      color: '#FFFFFF',
      opacity: 1,
      replaceExisting: false,
      priority: 10,
    },
    requirements: [
      {
        type: 'condition',
        conditionId: 'temperature',
        operator: 'lessThanOrEqual',
        value: 0,
      },
    ],
    effects: [],
  },
  {
    id: 'extremeHeat',
    name: 'Extreme Heat',
    description: 'Dangerously high temperatures.',
    overlayMode: 'temperature',
    appearance: {
      symbol: 'builtin:skull',
      color: '#FFFFFF',
      opacity: 1,
      replaceExisting: false,
      priority: 10,
    },
    requirements: [
      {
        type: 'condition',
        conditionId: 'temperature',
        operator: 'greaterThanOrEqual',
        value: 100,
      },
    ],
    effects: [],
  },
    {
    id: 'blizzard',
    name: 'Blizzard',
    description: 'Heavy snowfall accompanied by powerful winds and dangerously low temperatures.',
    overlayMode: 'stormSystems',
    appearance: {
      symbol: 'builtin:blizzard',
      color: '#FFFFFF',
      opacity: 1,
      replaceExisting: false,
      priority: 10,
    },
    requirements: [
      {
        type: 'condition',
        conditionId: 'pressure',
        operator: 'equals',
        value: -1,
      },
      {
        type: 'condition',
        conditionId: 'precipitation',
        operator: 'equals',
        value: 'heavy',
      },
      {
        type: 'condition',
        conditionId: 'precipitationType',
        operator: 'equals',
        value: 'snow',
      },
      {
        type: 'any',
        requirements: [
          {
            type: 'condition',
            conditionId: 'windStrength',
            operator: 'equals',
            value: 'strong',
          },
          {
            type: 'condition',
            conditionId: 'windStrength',
            operator: 'equals',
            value: 'severe',
          },
        ],
      },
      {
        type: 'condition',
        conditionId: 'temperature',
        operator: 'lessThanOrEqual',
        value: 20,
      },
    ],
    effects: [
      {
        conditionId: 'temperature',
        operation: 'add',
        value: -10,
      },
    ],
  },
  {
    id: 'fog',
    name: 'Fog',
    description: 'Suspended moisture reduces visibility.',
    overlayMode: 'visibility',
    appearance: {
      symbol: 'fill',
      color: '#2d22fa',
      opacity: 0.6,
      replaceExisting: true,
      priority: 10,
    },
    requirements: [
      {
        type: 'condition',
        conditionId: 'visibility',
        operator: 'equals',
        value: 'haze',
      },
      {
        type: 'condition',
        conditionId: 'temperature',
        operator: 'greaterThanOrEqual',
        value: 33,
      },
      {
        type: 'condition',
        conditionId: 'temperature',
        operator: 'lessThanOrEqual',
        value: 60,
      },
      {
        type: 'condition',
        conditionId: 'windSpeed',
        operator: 'lessThanOrEqual',
        value: 10,
      },
    ],
    effects: [],
  },
  {
  id: 'lightning',
  name: 'Lightning',
  description: 'Atmospheric electrical discharges.',
  overlayMode: 'stormSystems',
  appearance: {
    symbol: 'builtin:lightning',
    color: '#FFD700',
    opacity: 1,
    replaceExisting: false,
    priority: 10,
  },
  requirements: [
    {
      type: 'condition',
      conditionId: 'cloudCover',
      operator: 'equals',
      value: 'overcast',
    },
    {
      type: 'condition',
      conditionId: 'pressure',
      operator: 'equals',
      value: -1,
    },
    {
      type: 'any',
      requirements: [
        {
          type: 'all',
          requirements: [
            {
              type: 'condition',
              conditionId: 'precipitation',
              operator: 'equals',
              value: 'heavy',
            },
            {
              type: 'condition',
              conditionId: 'temperature',
              operator: 'greaterThanOrEqual',
              value: 50,
            },
          ],
        },
        {
          type: 'all',
          requirements: [
            {
              type: 'condition',
              conditionId: 'precipitation',
              operator: 'equals',
              value: 'light',
            },
            {
              type: 'condition',
              conditionId: 'temperature',
              operator: 'greaterThanOrEqual',
              value: 80,
            },
          ],
        },
      ],
    },
  ],
  effects: [],
},
],

    generation: {
      enabled: true,

      minimumUpdateMinutes: 180,
      maximumUpdateMinutes: 1440,

      seasonalWeightVectors: [
        {
          seasonId: 'winter',

          visibility: [
            { targetId: 'clear', delta: 2 },
            { targetId: 'haze', delta: -2 },
          ],

          cloudCover: [
            { targetId: 'clear-skies', delta: -10 },
            { targetId: 'overcast', delta: 10 },
          ],

          precipitation: [
            { targetId: 'dry', delta: 2 },
            { targetId: 'light', delta: -1 },
            { targetId: 'heavy', delta: -1 },
          ],

          windStrength: [
            { targetId: 'light', delta: -5 },
            { targetId: 'moderate', delta: 3 },
            { targetId: 'strong', delta: 2 },
          ],
        },

        {
          seasonId: 'spring',

          visibility: [
            { targetId: 'clear', delta: -2 },
            { targetId: 'haze', delta: 2 },
          ],

          cloudCover: [
            { targetId: 'clear-skies', delta: -15 },
            { targetId: 'partly-cloudy', delta: 10 },
            { targetId: 'overcast', delta: 5 },
          ],

          precipitation: [
            { targetId: 'dry', delta: -10 },
            { targetId: 'light', delta: 7 },
            { targetId: 'heavy', delta: 3 },
          ],

          windStrength: [
            { targetId: 'light', delta: -10 },
            { targetId: 'moderate', delta: 6 },
            { targetId: 'strong', delta: 3 },
            { targetId: 'severe', delta: 1 },
          ],
        },

        {
          seasonId: 'summer',

          visibility: [],

          cloudCover: [
            { targetId: 'clear-skies', delta: 10 },
            { targetId: 'partly-cloudy', delta: -5 },
            { targetId: 'overcast', delta: -5 },
          ],

          precipitation: [
            { targetId: 'dry', delta: 2 },
            { targetId: 'light', delta: -1 },
            { targetId: 'heavy', delta: -1 },
          ],

          windStrength: [
            { targetId: 'light', delta: 5 },
            { targetId: 'moderate', delta: -3 },
            { targetId: 'strong', delta: -2 },
          ],
        },
      ],
    },
  };

  

export function createDefaultEnvironmentDefinitions():
  EnvironmentDefinitions
{
  return structuredClone(
    DEFAULT_ENVIRONMENT_DEFINITIONS
  );
}