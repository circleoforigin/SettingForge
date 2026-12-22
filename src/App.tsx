import './App.css';
import './css/Overlays.css';
import { createSeed } from '@settingforge/module-sdk';
import { ensureWorldSeed } from './worlds/ensureWorldSeed';
import { moduleRegistry } from './modules/registry';
import { registerWorldHostService } from './worlds/WorldHostService';
import { useEffect, useRef, useState } from 'react';
import { hostEventBroker } from './events/HostEventBroker';
import { registerStorageHostServices} from './services/StorageHostService';
import { registerFileHostServices } from './services/FileHostService';
import { modulePresenceService } from './modules/ModulePresenceService';
import { resolveModuleEntry } from './modules/ModuleEntryResolver';
import type { World } from './models/World';
import { worldRepository } from './worlds/WorldRepository';
import { projectLifecycleService } from './projects/ProjectLifecycleService';
import { overlayRegistry } from './overlays/registry';
import { OverlayManager } from './overlays/OverlayManager';
import type { OverlayMountId } from './overlays/OverlayPlacement';
import { rulesetRegistry } from './rules/RulesetRegistry';
import { registerRulesHostService } from './rules/RulesHostService';
import { occurrenceService } from './overlays/occurrence/OccurrenceService';
import { occurrenceProducerRegistry } from './overlays/occurrence/OccurrenceProducerRegistry';
import { occurrenceCoordinator } from './overlays/occurrence/OccurrenceCoordinator';
import { celestialService } from './simulation/CelestialService';
import { celestialMarkerRegistry } from './simulation/CelestialMarkers';
import { registerCelestialQueryHandlers } from './overlays/celestial/CelestialQueryHandlers';
import { CelestialSettingsDialog } from './overlays/celestial/CelestialSettingsDialog';
import {
  MessengerOverlay,
  useMessengerOverlay,
} from './overlays/messenger/MessengerOverlay';
import {
  SimClockOverlay,
  useSimClockOverlay,
} from './overlays/simClock/SimClockOverlay';
import { useOccurrenceOverlay } from './overlays/occurrence/OccurrenceOverlay';
import { OccurrenceSurface } from './overlays/occurrence/OccurrenceSurface';
import { simulationClockService } from './simulation/SimulationClockService';
import { createDefaultSimClockSettings } from './simulation/SimClockSettings';
import { registerOccurrenceHostService } from './overlays/occurrence/OccurrenceHostService';
import { environmentService } from './simulation/EnvironmentService';
import { EnvironmentSettingsDialog } from './overlays/environment/EnvironmentSettingsDialog';
import {
  registerCapabilityHostService,
  sendCapabilityCatalogTo,
  sendRetainedEventStateTo,
} from './capabilities/CapabilityHostService';
import type {
  ProjectCreateResponse,
  ProjectLoadFailedPayload,
  ProjectLoadedPayload,
  ProjectSummary,
} from '@settingforge/module-sdk';
import {
  LoadQueueService,
  type LoadQueueItem,
} from './loading/LoadQueueService';
import {
  REGIONS_WEATHER_CHANGED,
  type RegionsWeatherChangedPayload,
} from './simulation/EnvironmentEvents';

type NewWorldProjectSource =
  | 'create'
  | 'import';

interface NewWorldModuleSelection {
  moduleId: string;
  source: NewWorldProjectSource;
  importedProjectId?: string;
}

interface WorldCreationFailure {
  moduleId: string;
  message: string;
}

interface WorldCreationOperation {
  runId: string;
  worldId: string;
  worldName: string;
  createdAt: Date;
  projectReferences: World['modules'];
  failures: WorldCreationFailure[];
}

interface WorldAddModuleOperation {
  runId: string;
  world: World;
  moduleId: string;
  projectReference?: {
    moduleId: string;
    projectId: string;
  };
  failure?: string;
}

interface ModuleProjectStatus {
  projectId?: string;
  projectName?: string;
  dirty: boolean;
}

interface WorldSaveNotice {
  kind: 'success' | 'warning' | 'error';
  message: string;
}

interface OpenModuleProject {
  moduleId: string;
  projectId: string;
  projectName?: string;
  dirty: boolean;
}

interface ProjectStatusScan {
  projects: OpenModuleProject[];
  failures: string[];
}

interface SaveAllResult {
  statusFailures: string[];
  projectSaveFailures: string[];
}

type CloseTarget = 'world' | 'application';

const TRANSIENT_NOTICE_DURATION_MS = 8000;
const CORE_OVERLAY_IDS = new Set([
  'sim-clock',
  'environment',
  'celestial',
]);

const isCoreOverlay = (overlayId: string): boolean =>
  CORE_OVERLAY_IDS.has(overlayId);

function App()
{
  const activeWorldRef =
    useRef<World | null>(null);

  const [overlayManager] = useState(
    () => new OverlayManager()
  );

  const [activeOverlays, setActiveOverlays] = useState(
    () => overlayManager.getAllActive()
  );
    const [
    expandedBottomOverlays,
    setExpandedBottomOverlays,
  ] = useState<
    Partial<
      Record<
        OverlayMountId,
        string
      >
    >
  >({});

  const toggleBottomOverlay = (
    mountId: OverlayMountId,
    overlayId: string
  ) =>
  {
    setExpandedBottomOverlays(
      (current) => ({
        ...current,

        [mountId]:
          current[mountId] === overlayId
            ? undefined
            : overlayId,
      })
    );
  };
  const [overlayFont, setOverlayFont] =
    useState('Arial, sans-serif');

  const isOverlayEnabled = (overlayId: string) =>
    overlayManager.isActive(overlayId);

  const setOverlayEnabled = (
    overlayId: string,
    enabled: boolean
  ) =>
  {
    if (isCoreOverlay(overlayId) && !enabled)
    {
      return;
    }

    const overlay =
      overlayRegistry.get(overlayId);

    if (
      !overlay ||
      overlay.layout !== 'positioned'
    )
    {
      return;
    }

    if (enabled)
    {
      overlayManager.enable(
        overlayId,
        overlay.defaultMount,
        overlay.allowedMounts
      );
    }
    else
    {
      overlayManager.disable(overlayId);
    }

    setActiveOverlays(
      overlayManager.getAllActive()
    );

    if (activeWorldRef.current)
    {
      setWorldRuntimeDirty(true);
    }
  };

  const enableCoreOverlays = () =>
{
  for (const overlayId of CORE_OVERLAY_IDS)
  {
    const overlay =
      overlayRegistry.get(overlayId);

    if (
      !overlay ||
      overlay.layout !== 'positioned' ||
      overlayManager.isActive(overlayId)
    )
    {
      continue;
    }

    overlayManager.enable(
      overlay.id,
      overlay.defaultMount,
      overlay.allowedMounts
    );
  }
};

const setOverlayMount = (
  overlayId: string,
  mountId: OverlayMountId
) =>
{
  const overlay =
    overlayRegistry.get(overlayId);

  if (
    !overlay ||
    overlay.layout !== 'positioned'
  )
  {
    return false;
  }

  const result =
    overlayManager.setMount(
      overlayId,
      mountId,
      overlay.allowedMounts
    );

  if (!result)
  {
    return false;
  }

  setActiveOverlays(
    overlayManager.getAllActive()
  );

  if (activeWorldRef.current)
  {
    setWorldRuntimeDirty(true);
  }

  return true;
};

const messenger = useMessengerOverlay();
const simClock = useSimClockOverlay();
const occurrences = useOccurrenceOverlay();

const captureWorldRuntimeState = (
  world: World
): World =>
{
  return {
    ...world,

simulation: {
  time: simulationClockService.getTime(),
  simClockSettings: structuredClone(simClock.settings),
  environmentSettings: environmentService.getSettings(),
  environmentState: environmentService.getState(),
  celestialSettings: celestialService.getSettings(),
},  

overlays:
  overlayRegistry
    .getAll()
    .filter(
      (overlay) =>
        overlay.layout ===
        'positioned'
    )
    .map((overlay) =>
        {
          const active = overlayManager.getActive(overlay.id);

          return {
            overlayId: overlay.id,
            mountId: active?.mountId,
          };
        }),

    updatedAt: new Date(),
  };
};

  const loadQueueRef = useRef<LoadQueueService | null>(null);

  useEffect(() => {
  const stopBroker = hostEventBroker.start();

  const unregisterOverlayCapabilities =
    overlayRegistry.registerCapabilities();

    const publishCelestialMarkers = () =>
{
  hostEventBroker.emitOverlayEvent(
    'celestial',
    'Celestial.MarkersChanged',
    {
      markers:
        celestialMarkerRegistry.getMarkers(),
    }
  );
};

const unsubscribeCelestialMarkers =
  celestialMarkerRegistry.subscribe(
    publishCelestialMarkers
  );

const unsubscribeOverlayEvents =
  overlayRegistry.subscribeEvents(
    hostEventBroker.subscribe.bind(
      hostEventBroker
    )
  );

// Publish the current marker state.
publishCelestialMarkers();

  const unregisterStorageServices =
    registerStorageHostServices(
      hostEventBroker.registerRequestHandler.bind(
        hostEventBroker
      )
    );

  const unregisterFileServices =
    registerFileHostServices(
      hostEventBroker.registerRequestHandler.bind(
        hostEventBroker
      )
    );

const unregisterCapabilityService =
  registerCapabilityHostService(
    hostEventBroker.registerRequestHandler.bind(
      hostEventBroker
    )
  );

const unregisterCelestialQueries =
  registerCelestialQueryHandlers(
    hostEventBroker.registerRequestHandler.bind(
      hostEventBroker
    )
  );

const unregisterRulesService =
  registerRulesHostService(
    hostEventBroker.registerRequestHandler.bind(
      hostEventBroker
    ),
    () => activeWorldRef.current
  );

const unregisterWorldService =
  registerWorldHostService(
    hostEventBroker.registerRequestHandler.bind(
      hostEventBroker
    ),
    () => activeWorldRef.current
  );

const unregisterOccurrenceService =
  registerOccurrenceHostService(
    hostEventBroker.registerRequestHandler.bind(
      hostEventBroker
    )
  );

occurrenceProducerRegistry.registerGlobal('overlay:celestial');

const unsubscribeGlobalForecast =
  simulationClockService.subscribe(
    (committedTime) =>
    {
      if (!activeWorldRef.current)
      {
        return;
      }

      occurrenceCoordinator.requestGlobalCoverage(
        committedTime
      );
    }
  );

const unregisterModuleReady =
  hostEventBroker.subscribe(
    'module.ready',
    (message) => {
      if (message.sourceModuleId === 'settingforge')
      {
        return;
      }
      const payload =
        message.payload as
          | {
              capabilities?: {
                events?: string[];
              };
            }
          | undefined;

      const presence = modulePresenceService.markReady(
        message.sourceModuleId,
        payload?.capabilities
      );
      console.info(
        `[ModuleReady] presence=${presence.id}:${presence.state}`
      );

setReadyModuleIds((current) => {
  if (current.includes(message.sourceModuleId)) {
    return current;
  }

  return [...current, message.sourceModuleId];
});

modulePresenceService.sendSnapshotTo(
  message.sourceModuleId
);

sendCapabilityCatalogTo(
  message.sourceModuleId
);

sendRetainedEventStateTo(
  message.sourceModuleId
);

loadQueueRef.current?.completeModule(
  message.sourceModuleId
);
    }
  );

  const unregisterProjectLoaded =
  hostEventBroker.subscribe(
    'project.loaded',
    (message) => {
      const payload =
        message.payload as ProjectLoadedPayload;

      if (!payload) return;

      console.info(
        `[LoadQueue] project.loaded ${message.sourceModuleId} ` +
        `loadId=${payload.loadId}`
      );

      loadQueueRef.current?.completeProject(
        message.sourceModuleId,
        payload.projectId,
        payload.loadId
      );
    }
  );

  const unregisterProjectLoadFailed =
  hostEventBroker.subscribe(
    'project.loadFailed',
    (message) => {
      const payload =
        message.payload as ProjectLoadFailedPayload;

      if (!payload) return;

      console.error(
        `[LoadQueue] project.loadFailed ${message.sourceModuleId} ` +
        `loadId=${payload.loadId}: ${payload.error}`
      );

      loadQueueRef.current?.failProject(
        message.sourceModuleId,
        payload.projectId,
        payload.loadId,
        payload.error ||
          'Project restoration failed.'
      );
    }
  );

  return () => {
    unsubscribeGlobalForecast();
    unregisterOverlayCapabilities();
    unregisterProjectLoadFailed();
    unregisterProjectLoaded();
    unregisterModuleReady();
    unregisterRulesService();
    unregisterWorldService();
    unregisterOccurrenceService();
    unregisterCelestialQueries();
    unregisterCapabilityService();
    unregisterFileServices();
    unregisterStorageServices();
    occurrenceProducerRegistry.unregisterGlobal('overlay:celestial');
    unsubscribeCelestialMarkers();
    unsubscribeOverlayEvents();
    stopBroker();
  };
}, []);
  
const [fileMenuOpen, setFileMenuOpen] = useState(false);
const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
const [
  environmentSettingsOpen,
  setEnvironmentSettingsOpen,
] = useState(false);
const [
  celestialSettingsOpen,
  setCelestialSettingsOpen,
] = useState(false);
const [activeWorld, setActiveWorld] = useState<World | null>(null);
const [worldRuntimeDirty, setWorldRuntimeDirty] = useState(false);
activeWorldRef.current = activeWorld;

const regionsOwnsWeather =
  activeWorld?.modules.some(
    module => module.moduleId === 'regions'
  ) ?? false;

useEffect(() =>
{
  environmentService.setWeatherAuthority(
    regionsOwnsWeather
      ? 'regions'
      : 'manual'
  );
}, [regionsOwnsWeather]);

useEffect(() =>
{
  return hostEventBroker.subscribe(
    REGIONS_WEATHER_CHANGED,
    message =>
    {
      if (message.sourceModuleId !== 'regions')
      {
        return;
      }

      const payload =
        message.payload as RegionsWeatherChangedPayload;

      const regionsProject =
        activeWorldRef.current?.modules.find(
          module => module.moduleId === 'regions'
        );

      if (
        !payload ||
        !regionsProject ||
        regionsProject.projectId !== payload.projectId ||
        !payload.weather ||
        payload.time !== simulationClockService.getTime()
      )
      {
        return;
      }

      environmentService.setRegionsWeather(
        payload.weather
      );

      environmentService.setLocation({
        pieceName: payload.pieceName,
        mapName: payload.mapName,
        areaName: payload.areaName,
      });
    }
  );
}, []);

useEffect(() =>
{
  return environmentService.subscribe(() =>
  {
    if (activeWorldRef.current)
    {
      setWorldRuntimeDirty(true);
    }
  });
}, []);

useEffect(() =>
{
  return celestialService.subscribe(() =>
  {
    if (activeWorldRef.current)
    {
      setWorldRuntimeDirty(true);
    }
  });
}, []);

useEffect(() =>
{
  const synchronizeSeason = () =>
  {
    if (!activeWorldRef.current)
    {
      return;
    }

    if (!simClock.activeEra)
    {
      return;
    }

    const seasonId =
      celestialService.getSeasonAtTime(
        simulationClockService.getTime(),
        simClock.activeEra
      );

    if (!seasonId)
    {
      return;
    }

    environmentService.setActiveSeason(
      seasonId
    );
  };

  const unsubscribeClock =
    simulationClockService.subscribe(
      synchronizeSeason
    );

  const unsubscribeCelestial =
    celestialService.subscribe(
      synchronizeSeason
    );

  synchronizeSeason();

  return () =>
  {
    unsubscribeClock();
    unsubscribeCelestial();
  };
}, [
  activeWorld,
  simClock.activeEra,
]);

const availableRulesets = rulesetRegistry.getAll();

const handleSelectRuleset = async (
  rulesetId: string,
  version: string
) => {
  if (
    !activeWorld ||
    activeWorld.ruleset
  ) {
    return;
  }

  try {
    const updatedWorld =
      await worldRepository.setRuleset(
        activeWorld.id,
        {
          rulesetId,
          version,
        }
      );

    environmentService.setRuleset(
      updatedWorld.ruleset
    );

    setActiveWorld(updatedWorld);

    setWorldSaveNotice({
      kind: 'success',
      message:
        'Ruleset assigned to World.',
    });

    setSettingsMenuOpen(false);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to assign Ruleset.';

    setWorldSaveNotice({
      kind: 'error',
      message,
    });
  }
};

useEffect(() => {
  const title = activeWorld
    ? `SettingForge — ${activeWorld.name}.world`
    : 'SettingForge';

  void window.settingForge.window.setTitle(title);
}, [activeWorld]);

  const [showNewWorldDialog, setShowNewWorldDialog] =
    useState(false);

  const [newWorldName, setNewWorldName] = useState('');

  const [
  newWorldModuleSelections,
  setNewWorldModuleSelections,
] = useState<NewWorldModuleSelection[]>([]);

const [worldCreating, setWorldCreating] =
  useState(false);

const [
  newWorldImportProjects,
  setNewWorldImportProjects,
] = useState<Record<string, ProjectSummary[]>>(
  {}
);

const [
  newWorldImportLoadingModuleIds,
  setNewWorldImportLoadingModuleIds,
] = useState<string[]>([]);

const [
  newWorldImportErrors,
  setNewWorldImportErrors,
] = useState<Record<string, string>>(
  {}
);

const [worldCreateError, setWorldCreateError] =
  useState<string | null>(null);

const worldCreationOperationRef =
  useRef<WorldCreationOperation | null>(
    null
  );

const pendingImportListModuleRef =
  useRef<string | null>(null);  

const worldAddModuleOperationRef =
  useRef<WorldAddModuleOperation | null>(
    null
  );

const [
  addWorldModuleId,
  setAddWorldModuleId,
] = useState<string | null>(
  null
);

const [
  addWorldModuleSource,
  setAddWorldModuleSource,
] = useState<NewWorldProjectSource>(
  'create'
);

const [
  addWorldModuleImportedProjectId,
  setAddWorldModuleImportedProjectId,
] = useState('');

const [
  addWorldModuleProjects,
  setAddWorldModuleProjects,
] = useState<ProjectSummary[]>(
  []
);

const [
  addWorldModuleLoading,
  setAddWorldModuleLoading,
] = useState(false);

const [
  addWorldModuleError,
  setAddWorldModuleError,
] = useState<string | null>(
  null
);

  const [showLoadWorldDialog, setShowLoadWorldDialog] =
    useState(false);

  const [savedWorlds, setSavedWorlds] = useState<World[]>([]);

  const [worldListLoading, setWorldListLoading] = useState(false);

  const [loadingWorldId, setLoadingWorldId] =
    useState<string | null>(null);

  const [worldLoadError, setWorldLoadError] =
    useState<string | null>(null);

  const worldLoadGenerationRef = useRef(0);

const [worldSaving, setWorldSaving] = useState(false);

const [worldSaveNotice, setWorldSaveNotice] =
  useState<WorldSaveNotice | null>(null);


// ============================================================
// WORLD LOAD QUEUE
// ============================================================

if (!loadQueueRef.current) {
  loadQueueRef.current =
    new LoadQueueService({
      loadModule: (moduleId) => {
        const presence =
          modulePresenceService.get(moduleId);

        // If this module is already running, there will not
        // necessarily be another module.ready event.
        // Treat its existing ready state as completion.
        if (presence?.state === 'ready') {
          queueMicrotask(() => {
            loadQueueRef.current?.completeModule(
              moduleId
            );
          });

          return;
        }

        enableRequiredModule(moduleId);
      },

      loadProject: (
        moduleId,
        projectId,
        loadId
      ) => {
        console.info(
          `[LoadQueue] dispatching project.load ${moduleId}`
        );

        return hostEventBroker.sendRequestToModule(
          moduleId,
          'project.load',
          {
            projectId,
            loadId,
          }
        );
      },

      createProject: (
        moduleId,
        projectName
      ) => {
        console.info(
          `[LoadQueue] dispatching project.create ${moduleId}`
        );

        void hostEventBroker
          .requestModule<ProjectCreateResponse>(
            moduleId,
            'project.create',
            {
              name: projectName,
            }
          )
          .then((response) => {
            loadQueueRef.current
              ?.completeProjectCreate({
                moduleId,
                projectId:
                  response.projectId,
                projectName:
                  response.projectName,
              });
          })
          .catch((error) => {
            const message =
              error instanceof Error
                ? error.message
                : 'Project creation failed.';

            loadQueueRef.current
              ?.failProjectCreate(
                moduleId,
                message
              );
          });
      },
            renameProject: (
        moduleId,
        projectId,
        projectName
      ) => {
        console.info(
          `[LoadQueue] dispatching project.rename ${moduleId}`
        );

        void projectLifecycleService
          .renameProject(
            moduleId,
            projectId,
            projectName
          )
          .then((response) => {
            loadQueueRef.current
              ?.completeProjectRename({
                moduleId,
                projectId:
                  response.projectId,
                projectName:
                  response.projectName,
              });
          })
          .catch((error) => {
            const message =
              error instanceof Error
                ? error.message
                : 'Project rename failed.';

            loadQueueRef.current
              ?.failProjectRename(
                moduleId,
                projectId,
                message
              );
          });
      },
      
      projectCreated: (
        run,
        result
      ) => {
        console.info(
          `[LoadQueue] ${run.id} project.create completed ` +
          `${result.moduleId} → ${result.projectId}`
        );

        const addOperation =
          worldAddModuleOperationRef.current;

        if (
          addOperation?.runId ===
          run.id
        ) {
          addOperation.projectReference = {
            moduleId:
              result.moduleId,

            projectId:
              result.projectId,
          };

          return;
        }

        const operation =
          worldCreationOperationRef.current;

        if (
          !operation ||
          operation.runId !== run.id
        ) {
          return;
        }

        operation.projectReferences.push({
          moduleId:
            result.moduleId,

          projectId:
            result.projectId,
        });
      },

      projectRenamed: (
        run,
        result
      ) => {
        console.info(
          `[LoadQueue] ${run.id} project.rename completed ` +
          `${result.moduleId} → ${result.projectId}`
        );

        const addOperation =
          worldAddModuleOperationRef.current;

        if (
          addOperation?.runId ===
          run.id
        ) {
          addOperation.projectReference = {
            moduleId:
              result.moduleId,

            projectId:
              result.projectId,
          };

          return;
        }

        const operation =
          worldCreationOperationRef.current;

        if (
          !operation ||
          operation.runId !== run.id
        ) {
          return;
        }

        const alreadyRecorded =
          operation.projectReferences.some(
            (reference) =>
              reference.moduleId ===
                result.moduleId &&
              reference.projectId ===
                result.projectId
          );

        if (!alreadyRecorded) {
          operation.projectReferences.push({
            moduleId:
              result.moduleId,

            projectId:
              result.projectId,
          });
        }
      },

      failed: (run, item, message) => {
        console.error(
          `[LoadQueue] ${run.id} ${item.type} failed:`,
          message
        );

        const addOperation =
          worldAddModuleOperationRef.current;

        if (
          addOperation?.runId ===
          run.id
        ) {
          addOperation.failure =
            message;

          return;
        }

        const creationOperation =
          worldCreationOperationRef.current;

        if (
          creationOperation?.runId ===
          run.id
        ) {
          creationOperation.failures.push({
            moduleId:
              item.moduleId,

            message,
          });

          return;
        }

        setWorldLoadError((current) =>
          current
            ? `${current} ${message}`
            : message
        );
      },

      completed: (run) => {
        console.info(
          `[LoadQueue] ${run.id} complete`
        );

        if (
          run.id.startsWith(
            'world.import-list:'
          )
        ) {
          const moduleId =
            pendingImportListModuleRef.current;

          pendingImportListModuleRef.current =
            null;

          if (moduleId) {
            void requestNewWorldImportProjects(
              moduleId
            );
          }

          return;
        }

                const addOperation =
          worldAddModuleOperationRef.current;

        if (
          addOperation?.runId ===
          run.id
        ) {
          worldAddModuleOperationRef.current =
            null;

          const reference =
            addOperation.projectReference;

          if (
            !reference ||
            addOperation.failure
          ) {
            setAddWorldModuleLoading(
              false
            );

            setAddWorldModuleError(
              addOperation.failure ??
              'The module Project could not be prepared.'
            );

            return;
          }

          const updatedWorld =
            captureWorldRuntimeState({
              ...addOperation.world,

              modules: [
                ...addOperation.world.modules,
                reference,
              ],
          });

          void worldRepository.saveWorld(updatedWorld)
            .then(() => {
              setActiveWorld(updatedWorld);
              setWorldRuntimeDirty(false);
              setActiveModuleId(reference.moduleId);
              setModuleManagerOpen(false);
              setAddWorldModuleId(null);
              setAddWorldModuleProjects([]);
              setAddWorldModuleImportedProjectId('');

              setWorldSaveNotice({
                kind:
                  'success',

                message:
                  `Added ${
                    moduleRegistry.get(
                      reference.moduleId
                    )?.name ??
                    reference.moduleId
                  } to ${updatedWorld.name}.world.`,
              });
            })
            .catch((error) => {
              const message =
                error instanceof Error
                  ? error.message
                  : 'Unable to update the World manifest.';

              console.error(
                'Unable to save World after adding module:',
                error
              );

              setAddWorldModuleError(message);
            })
            .finally(() => {
              setAddWorldModuleLoading(
                false
              );
            });

          return;
        }

        const operation =
          worldCreationOperationRef.current;

        if (
          !operation ||
          operation.runId !== run.id
        ) {
          return;
        }

        worldCreationOperationRef.current =
          null;

        if (
          operation.projectReferences.length === 0
        ) {
          setWorldCreating(
            false
          );

          const failureDetails =
            operation.failures
              .map(
                (failure) =>
                  `${failure.moduleId}: ${failure.message}`
              )
              .join(' ');

          setWorldCreateError(
            failureDetails ||
              'No module was able to create a Project. The World was not created.'
          );

          return;
        }

environmentService.restoreWorldState();
environmentService.setRuleset(undefined);

celestialService.restoreWorldState();

        const world: World = {
          id: operation.worldId,
          name: operation.worldName,
          seed: createSeed(operation.worldName),
          modules: operation.projectReferences,

          simulation: {
            time: 0,
            simClockSettings: createDefaultSimClockSettings(),
            environmentSettings: environmentService.getSettings(),
            environmentState: environmentService.getState(),
            celestialSettings: celestialService.getSettings(),
          },        

          overlays: [],

          createdAt: operation.createdAt,
          updatedAt: operation.createdAt,
        };

        simClock.restoreWorldState(
          0,
          createDefaultSimClockSettings()
        );

        overlayManager.clear();
        enableCoreOverlays();
        setActiveOverlays(overlayManager.getAllActive());

        const coreOverlay = overlayRegistry.get('sim-clock');

        if (coreOverlay?.layout === 'positioned')
        {
          overlayManager.enable(
            coreOverlay.id,
            coreOverlay.defaultMount,
            coreOverlay.allowedMounts
          );
        }

void worldRepository
  .saveWorld(world)
  .then(() => {
    setActiveWorld(world);

    const settings =
      world.simulation!.simClockSettings;

    const activeEra =
      settings.eras.find(
        (era) =>
          era.id === settings.activeEraId
      ) ??
      settings.eras[0];

    if (activeEra)
    {
      occurrenceService.clearGlobal();

      occurrenceCoordinator.initializeGlobalCoverage(
        world.simulation!.time,
        activeEra
      );
    }

    setWorldRuntimeDirty(false);

            setActiveModuleId(
              world.modules[0]
                ?.moduleId ??
                null
            );

            if (
              operation.failures.length > 0
            ) {
              const failedModules =
                operation.failures
                  .map(
                    (failure) =>
                      failure.moduleId
                  )
                  .join(', ');

              setWorldSaveNotice({
                kind: 'warning',
                message:
                  `Created ${world.name}.world, but ` +
                  `${failedModules} could not create a Project ` +
                  `and was not added to the World.`,
              });
            } else {
              setWorldSaveNotice({
                kind: 'success',
                message:
                  `Created ${world.name}.world.`,
              });
            }

            setNewWorldName('');

            setNewWorldModuleSelections(
              []
            );

            setShowNewWorldDialog(
              false
            );
          })
          .catch((error) => {
            const message =
              error instanceof Error
                ? error.message
                : 'Unable to save the new World.';

            console.error(
              'Unable to save new World:',
              error
            );

            setWorldCreateError(
              message
            );
          })
          .finally(() => {
            setWorldCreating(
              false
            );
          });
      },
    });
}


useEffect(() => {
  if (!worldLoadError || showLoadWorldDialog) return;

    const timeoutId = window.setTimeout(() => {
      setWorldLoadError(null);
    }, TRANSIENT_NOTICE_DURATION_MS);

    return () => window.clearTimeout(timeoutId);
  }, [showLoadWorldDialog, worldLoadError]);

 

  const [showCloseWorldDialog, setShowCloseWorldDialog] =
    useState(false);

  useEffect(() => {
    if (!worldSaveNotice || showCloseWorldDialog) return;

    const timeoutId = window.setTimeout(() => {
      setWorldSaveNotice(null);
    }, TRANSIENT_NOTICE_DURATION_MS);

    return () => window.clearTimeout(timeoutId);
  }, [showCloseWorldDialog, worldSaveNotice]);

  const [closeWorldProjects, setCloseWorldProjects] =
    useState<OpenModuleProject[]>([]);

  const [worldClosing, setWorldClosing] = useState(false);

  const [closeTarget, setCloseTarget] =
    useState<CloseTarget>('world');

  const [showDeleteWorldDialog, setShowDeleteWorldDialog] =
    useState(false);

  const [worldPendingDelete, setWorldPendingDelete] =
    useState<World | null>(null);

  const [worldDeleting, setWorldDeleting] = useState(false);

  const [worldDeleteError, setWorldDeleteError] =
    useState<string | null>(null);

  const [worldDeleteMessage, setWorldDeleteMessage] =
    useState<string | null>(null);

  const [moduleManagerOpen, setModuleManagerOpen] =
    useState(false);

  const [applicationSettingsOpen, setApplicationSettingsOpen] =
    useState(false);

  const [fullScreen, setFullScreen] =
    useState(false);

  const [enabledModuleIds, setEnabledModuleIds] =
    useState<string[]>([]);    

  useEffect(() =>
  {
    void window.settingForge.window
      .isFullScreen()
      .then(setFullScreen);
  }, []);

  async function handleFullScreenChange()
  {
    const enabled =
      await window.settingForge.window
        .setFullScreen(!fullScreen);

    setFullScreen(enabled);
  }

  const [readyModuleIds, setReadyModuleIds] =
  useState<string[]>([]);

  const readyModules = readyModuleIds
    .map((id) => moduleRegistry.get(id))
    .filter((module) => module !== undefined);

  const [activeModuleId, setActiveModuleId] =
    useState<string | null>(null);

  useEffect(() => {
  hostEventBroker.setModuleFocusHandler(
    (moduleId) => {
      setActiveModuleId(
        moduleId
      );
    }
  );

  return () => {
    hostEventBroker.setModuleFocusHandler(
      null
    );
  };
}, []);

  const enabledModules =
    enabledModuleIds
      .map((id) => moduleRegistry.get(id))
      .filter((module) => module !== undefined);

  const availableModules = moduleRegistry.getAll();

  const activeModule =
    activeModuleId
      ? moduleRegistry.get(activeModuleId)
      : undefined;

function handleNewWorld() {
  setNewWorldName('');
  setNewWorldModuleSelections([]);
  setNewWorldImportProjects({});
  setNewWorldImportLoadingModuleIds([]);
  setNewWorldImportErrors({});
  setWorldCreateError(null);
  setShowNewWorldDialog(true);
}

function toggleNewWorldModule(
  moduleId: string
) {
  setNewWorldModuleSelections(
    (current) => {
      const existing =
        current.find(
          (selection) =>
            selection.moduleId === moduleId
        );

      if (existing) {
        return current.filter(
          (selection) =>
            selection.moduleId !== moduleId
        );
      }

      return [
        ...current,
        {
          moduleId,
          source: 'create',
        },
      ];
    }
  );
}

function setNewWorldModuleSource(
  moduleId: string,
  source: NewWorldProjectSource
) {
  setNewWorldModuleSelections(
    (current) =>
      current.map((selection) =>
        selection.moduleId === moduleId
          ? {
              ...selection,
              source,
              importedProjectId:
                source === 'import'
                  ? selection.importedProjectId
                  : undefined,
            }
          : selection
      )
  );

  if (
    source === 'import' &&
    !newWorldImportProjects[moduleId]
  ) {
    void loadNewWorldImportProjects(
      moduleId
    );
  }
}

async function loadNewWorldImportProjects(
  moduleId: string
) {
  setNewWorldImportErrors(
    (current) => {
      const next = {
        ...current,
      };

      delete next[moduleId];

      return next;
    }
  );

  setNewWorldImportLoadingModuleIds(
    (current) =>
      current.includes(moduleId)
        ? current
        : [...current, moduleId]
  );

  const presence =
    modulePresenceService.get(
      moduleId
    );

  if (
    presence?.state !== 'ready'
  ) {
    pendingImportListModuleRef.current =
      moduleId;

    loadQueueRef.current?.replace(
      {
        id:
          `world.import-list:${moduleId}:${crypto.randomUUID()}`,
      },
      [
        {
          id:
            crypto.randomUUID(),

          type:
            'module.load',

          moduleId,
        },
      ]
    );

    return;
  }

  await requestNewWorldImportProjects(
    moduleId
  );
}

async function requestNewWorldImportProjects(
  moduleId: string
) {
  try {
    const response =
      await projectLifecycleService
        .listProjects(moduleId);

    setNewWorldImportProjects(
      (current) => ({
        ...current,
        [moduleId]:
          response.projects,
      })
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to load Projects.';

    console.error(
      `Unable to list Projects for ${moduleId}:`,
      error
    );

    setNewWorldImportErrors(
      (current) => ({
        ...current,
        [moduleId]:
          message,
      })
    );
  } finally {
    setNewWorldImportLoadingModuleIds(
      (current) =>
        current.filter(
          (candidate) =>
            candidate !== moduleId
        )
    );
  }
}

async function handleCreateWorld() {
  const name =
    newWorldName.trim();

  if (!name) {
    setWorldCreateError(
      'Enter a World name.'
    );

    return;
  }

  if (
    newWorldModuleSelections.length === 0
  ) {
    setWorldCreateError(
      'Select at least one module.'
    );

    return;
  }

  if (worldCreating) {
    return;
  }

  const unknownModule =
    newWorldModuleSelections.find(
      (selection) =>
        !moduleRegistry.get(
          selection.moduleId
        )
    );

  if (unknownModule) {
    setWorldCreateError(
      `Module "${unknownModule.moduleId}" is not registered.`
    );

    return;
  }

  const incompleteImport =
    newWorldModuleSelections.find(
      (selection) =>
        selection.source ===
          'import' &&
        !selection.importedProjectId
    );

  if (incompleteImport) {
    const moduleName =
      moduleRegistry.get(
        incompleteImport.moduleId
      )?.name ??
      incompleteImport.moduleId;

    setWorldCreateError(
      `Select an existing Project for ${moduleName}.`
    );

    return;
  }

  setWorldCreating(
    true
  );

  setWorldCreateError(
    null
  );

  setWorldSaveNotice(
    null
  );

  /*
   * Validate ownership before changing
   * any imported Project.
   */
  try {
    for (
      const selection of
      newWorldModuleSelections
    ) {
      if (
        selection.source !==
          'import' ||
        !selection.importedProjectId
      ) {
        continue;
      }

      const owner =
        await worldRepository
          .findProjectOwner(
            selection.moduleId,
            selection.importedProjectId
          );

      if (owner) {
        const moduleName =
          moduleRegistry.get(
            selection.moduleId
          )?.name ??
          selection.moduleId;

        setWorldCreateError(
          `${moduleName} Project is already owned by ` +
          `${owner.worldName}.world.`
        );

        setWorldCreating(
          false
        );

        return;
      }
    }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to verify Project ownership.';

    console.error(
      'Unable to verify Project ownership:',
      error
    );

    setWorldCreateError(
      message
    );

    setWorldCreating(
      false
    );

    return;
  }

  const runId =
    `world.create:${crypto.randomUUID()}`;

  const worldId =
    crypto.randomUUID();

  const createdAt =
    new Date();

  const operation:
    WorldCreationOperation = {
      runId,
      worldId,
      worldName:
        name,
      createdAt,
      projectReferences:
        [],
      failures:
        [],
    };

  const queueItems:
    LoadQueueItem[] = [];

  /*
   * Phase 1:
   * Make every selected module ready.
   */
  for (
    const selection of
    newWorldModuleSelections
  ) {
    queueItems.push({
      id:
        crypto.randomUUID(),

      type:
        'module.load',

      moduleId:
        selection.moduleId,
    });
  }

  /*
   * Phase 2:
   * Create new Projects or rename
   * adopted Projects to the World name.
   */
  for (
    const selection of
    newWorldModuleSelections
  ) {
    if (
      selection.source ===
        'create'
    ) {
      queueItems.push({
        id:
          crypto.randomUUID(),

        type:
          'project.create',

        moduleId:
          selection.moduleId,

        projectName:
          name,
      });

      continue;
    }

    if (
      selection.importedProjectId
    ) {
      queueItems.push({
        id:
          crypto.randomUUID(),

        type:
          'project.rename',

        moduleId:
          selection.moduleId,

        projectId:
          selection.importedProjectId,

        projectName:
          name,
      });
    }
  }

  /*
   * Phase 3:
   * Imported Projects already existed,
   * so explicitly load them after adoption.
   *
   * Newly created Projects are already
   * active after project.create.
   */
  for (
    const selection of
    newWorldModuleSelections
  ) {
    if (
      selection.source !==
        'import' ||
      !selection.importedProjectId
    ) {
      continue;
    }

    queueItems.push({
      id:
        crypto.randomUUID(),

      type:
        'project.load',

      moduleId:
        selection.moduleId,

      projectId:
        selection.importedProjectId,

      loadId:
        crypto.randomUUID(),
    });
  }

  worldCreationOperationRef.current =
    operation;

  loadQueueRef.current?.replace(
    {
      id:
        runId,
    },
    queueItems
  );
}

async function handleOpenLoadWorld() {
  setFileMenuOpen(false);
  setWorldLoadError(null);
  setWorldSaveNotice(null);
  setSavedWorlds([]);
  setWorldListLoading(true);
  setShowLoadWorldDialog(true);

  try {
    setSavedWorlds(await worldRepository.loadWorlds());
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'Unable to load saved Worlds.';

    console.error('Unable to load saved Worlds:', error);
    setWorldLoadError(message);
  } finally {
    setWorldListLoading(false);
  }
}

async function handleOpenDeleteWorld() {
  setFileMenuOpen(false);
  setWorldDeleteError(null);
  setWorldDeleteMessage(null);
  setWorldPendingDelete(null);
  setSavedWorlds([]);
  setWorldListLoading(true);
  setShowDeleteWorldDialog(true);

  try {
    setSavedWorlds(await worldRepository.loadWorlds());
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'Unable to load saved Worlds.';

    console.error('Unable to load Worlds for deletion:', error);
    setWorldDeleteError(message);
  } finally {
    setWorldListLoading(false);
  }
}

async function waitForModuleReady(
  moduleId: string,
  timeoutMs = 5000
): Promise<void> {
  const existing =
    modulePresenceService.get(
      moduleId
    );

  if (
    existing?.state === 'ready'
  ) {
    return;
  }

  enableRequiredModule(
    moduleId
  );

  const startedAt =
    Date.now();

  while (
    modulePresenceService.get(
      moduleId
    )?.state !== 'ready'
  ) {
    if (
      Date.now() -
        startedAt >=
      timeoutMs
    ) {
      throw new Error(
        `${moduleId} did not become ready.`
      );
    }

    await new Promise<void>(
      (resolve) => {
        window.setTimeout(
          resolve,
          50
        );
      }
    );
  }
}

async function handleDeleteWorld() {
  if (
    !worldPendingDelete ||
    worldDeleting
  ) {
    return;
  }

  const world =
    worldPendingDelete;

  setWorldDeleting(
    true
  );

  setWorldDeleteError(
    null
  );

  setWorldDeleteMessage(
    null
  );

  const modulesStartedForDeletion =
    new Set<string>();

  try {
    /*
     * First make sure every module required by
     * this World actually exists.
     *
     * We do this before deleting anything so a
     * missing module cannot cause an avoidable
     * partial World deletion.
     */
    const missingModules =
      world.modules.filter(
        (reference) =>
          !moduleRegistry.get(
            reference.moduleId
          )
      );

    if (
      missingModules.length > 0
    ) {
      const names =
        missingModules
          .map(
            (reference) =>
              reference.moduleId
          )
          .join(', ');

      throw new Error(
        `World cannot be deleted because these modules are unavailable: ${names}.`
      );
    }

    /*
     * Ready every required module before deleting
     * any Project. This gives us the safest
     * possible starting point for the destructive
     * portion of the operation.
     */
    for (
      const reference of
      world.modules
    ) {
      const presence =
        modulePresenceService.get(
          reference.moduleId
        );

      if (
        presence?.state !==
        'ready'
      ) {
        modulesStartedForDeletion.add(
          reference.moduleId
        );
      }

      await waitForModuleReady(
        reference.moduleId
      );
    }

    /*
     * A World may currently be open. Its Projects
     * must be closed before their modules will
     * allow deletion.
     */
    for (
      const reference of
      world.modules
    ) {
      try {
        const status =
          await projectLifecycleService
            .getStatus(
              reference.moduleId
            );

        if (
          status.projectId ===
          reference.projectId
        ) {
          await projectLifecycleService
            .closeProject(
              reference.moduleId,
              true
            );
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to close Project.';

        throw new Error(
          `${reference.moduleId}: ${message}`
        );
      }
    }

    /*
     * Delete the Projects one at a time.
     *
     * If any deletion fails, stop immediately and
     * KEEP the World manifest. The manifest remains
     * our ownership/recovery record.
     */
    for (
      const reference of
      world.modules
    ) {
      try {
        const result =
          await projectLifecycleService
            .deleteProject(
              reference.moduleId,
              reference.projectId
            );

        if (
          !result.deleted
        ) {
          throw new Error(
            'Project was not deleted.'
          );
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Project deletion failed.';

        throw new Error(
          `${reference.moduleId}: ${message} ` +
          `The World file was kept so the remaining Project ownership can be recovered.`
        );
      }
    }

    /*
     * Only after every associated Project has been
     * successfully deleted do we remove the World
     * manifest itself.
     */
    const deleted =
      await worldRepository
        .deleteWorld(
          world.id
        );

    if (!deleted) {
      throw new Error(
        'All associated Projects were deleted, but the World file could not be deleted.'
      );
    }

    /*
     * If the deleted World was active, completely
     * clear its active runtime state.
     */
    if (activeWorld?.id === world.id)
    {
      worldLoadGenerationRef.current += 1;
      loadQueueRef.current?.clear();

      occurrenceCoordinator.clearGlobalCoverage();
      occurrenceService.clearGlobal();

      setActiveWorld(null);
      setWorldRuntimeDirty(false);

      simClock.restoreWorldState(
        0,
        createDefaultSimClockSettings()
      );

      environmentService.restoreWorldState();
      celestialService.restoreWorldState();
      
      environmentService.setRuleset(undefined);

      overlayManager.clear();
      setActiveOverlays(overlayManager.getAllActive());

      setShowCloseWorldDialog(false);
      setCloseWorldProjects([]);
      setWorldLoadError(null);
      setActiveModuleId(null);
    }

    /*
     * The deleted World no longer needs any of its
     * modules running.
     */
    for (
      const reference of
      world.modules
    ) {
      modulePresenceService
        .removeModule(
          reference.moduleId
        );
    }

    const deletedModuleIds =
      new Set(
        world.modules.map(
          (reference) =>
            reference.moduleId
        )
      );

    setReadyModuleIds(
      (current) =>
        current.filter(
          (moduleId) =>
            !deletedModuleIds.has(
              moduleId
            )
        )
    );

    setEnabledModuleIds(
      (current) =>
        current.filter(
          (moduleId) =>
            !deletedModuleIds.has(
              moduleId
            )
        )
    );

    setWorldPendingDelete(
      null
    );

    setWorldDeleteMessage(
      `Deleted ${world.name}.world and its associated Projects.`
    );

    setWorldSaveNotice({
      kind:
        'success',

      message:
        `Deleted ${world.name}.world and its associated Projects.`,
    });

    try {
      setSavedWorlds(
        await worldRepository
          .loadWorlds()
      );
    } catch (error) {
      console.error(
        'Unable to refresh saved Worlds:',
        error
      );

      setWorldDeleteError(
        'World deleted, but the saved World list could not be refreshed.'
      );
    }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to delete World.';

    console.error(
      'Unable to delete World:',
      error
    );

    setWorldDeleteError(
      message
    );

    /*
     * If deletion failed, shut down modules that
     * this operation started solely for deletion.
     *
     * Do not stop modules that were already ready
     * before we began.
     */
    for (
      const moduleId of
      modulesStartedForDeletion
    ) {
      modulePresenceService
        .removeModule(
          moduleId
        );

      setReadyModuleIds(
        (current) =>
          current.filter(
            (id) =>
              id !== moduleId
          )
      );

      setEnabledModuleIds(
        (current) =>
          current.filter(
            (id) =>
              id !== moduleId
          )
      );
    }
  } finally {
    setWorldDeleting(
      false
    );
  }
}

function enableRequiredModule(moduleId: string): void {
  const presence = modulePresenceService.get(moduleId);

  if (!presence || presence.state === 'stopped') {
    console.info(`[LoadQueue] enabling module ${moduleId}`);
    modulePresenceService.enableModule(moduleId);
  }

  setEnabledModuleIds((current) => {
    if (current.includes(moduleId)) return current;
    return [...current, moduleId];
  });
}

async function handleLoadWorld(worldId: string) {
  const generation = ++worldLoadGenerationRef.current;
  loadQueueRef.current?.clear();
  setLoadingWorldId(worldId);
  setWorldLoadError(null);

  try {
    let world = await worldRepository.loadWorld(worldId);
    if (generation !== worldLoadGenerationRef.current) return;

    if (!world)
    {
      throw new Error('The selected World could not be found.');
    }

    // Ensure older Worlds have a persistent seed.
    const seedResult = ensureWorldSeed(world);
    world = seedResult.world;

    if (seedResult.migrated)
    {
      await worldRepository.saveWorld(world);

      if (
        generation !==
        worldLoadGenerationRef.current
      )
      {
        return;
      }
    }

    const simulation = world.simulation;

    const restoredSettings =
      simulation?.simClockSettings ??
      createDefaultSimClockSettings();

    const restoredTime =
      simulation?.time ?? 0;

    const restoredEra =
      restoredSettings.eras.find(
        (era) =>
          era.id === restoredSettings.activeEraId
      ) ??
      restoredSettings.eras[0];

    occurrenceCoordinator.clearGlobalCoverage();
    occurrenceService.clearGlobal();

    if (restoredEra)
    {
      occurrenceCoordinator.initializeGlobalCoverage(
        restoredTime,
        restoredEra
      );
    }

    simClock.restoreWorldState(
      simulation?.time ?? 0,
      simulation?.simClockSettings ?? createDefaultSimClockSettings()
    );

    celestialService.restoreWorldState(
      simulation?.celestialSettings
    );

    environmentService.restoreWorldState(
      simulation?.environmentSettings,
      simulation?.environmentState
    );

    environmentService.setRuleset(
      world.ruleset
    );

    overlayManager.clear();

    for (const savedOverlay of world.overlays ?? [])
    {
      const overlay =
        overlayRegistry.get(
          savedOverlay.overlayId
        );

      if (
        !overlay ||
        overlay.layout !== 'positioned'
      )
      {
        continue;
      }

      let mountId =
        savedOverlay.mountId;

      if (!mountId)
      {
        switch (
          savedOverlay.placementIndex
        )
        {
          case 0:
          case 3:
            mountId = 'bottom-left';
            break;

          case 1:
          case 4:
            mountId = 'bottom-center';
            break;

          case 2:
          case 5:
            mountId = 'bottom-right';
            break;
        }
      }

      if (
        !mountId ||
        !overlay.allowedMounts.includes(
          mountId
        )
      )
      {
        mountId =
          overlay.defaultMount;
      }

      overlayManager.restore(
        overlay.id,
        mountId,
        overlay.allowedMounts
      );
    }
    enableCoreOverlays();
    setActiveOverlays(overlayManager.getAllActive());

    setActiveWorld(world);
    setWorldRuntimeDirty(false);
    setShowLoadWorldDialog(false);

   const missingModules = world.modules.filter(
  (reference) =>
    !moduleRegistry.get(reference.moduleId)
);

const knownModules = world.modules.filter(
  (reference) =>
    moduleRegistry.get(reference.moduleId)
);

const loadItems: LoadQueueItem[] = [];

// First load/enable every module, one at a time.
for (const reference of knownModules) {
  loadItems.push({
    id: crypto.randomUUID(),
    type: 'module.load',
    moduleId: reference.moduleId,
  });
}

// Then load each module's assigned Project,
// again one at a time.
for (const reference of knownModules) {
  loadItems.push({
    id: crypto.randomUUID(),
    type: 'project.load',
    moduleId: reference.moduleId,
    projectId: reference.projectId,
    loadId: crypto.randomUUID(),
  });
}

setActiveModuleId(
  knownModules[0]?.moduleId ?? null
);

for (const reference of missingModules) {
  const message =
    `${reference.moduleId}: Module is not registered.`;

  console.error(
    '[LoadQueue]',
    message
  );

  setWorldLoadError((current) =>
    current
      ? `${current} ${message}`
      : message
  );
}

loadQueueRef.current?.replace(
  {
    id: `world.load:${world.id}:${generation}`,
  },
  loadItems
);
  } catch (error) {
    if (generation !== worldLoadGenerationRef.current) return;
    const message = error instanceof Error
      ? error.message
      : 'Unable to load the selected World.';

    console.error('Unable to load World:', error);
    setWorldLoadError(message);
  } finally {
    if (generation === worldLoadGenerationRef.current) {
      setLoadingWorldId(null);
    }
  }
}

function getReadyModuleIds(): string[] {
  return readyModuleIds.filter((moduleId) => {
    return modulePresenceService.get(moduleId)?.state === 'ready';
  });
}

function requestProjectStatuses(moduleIds: string[]) {
  return Promise.allSettled(
    moduleIds.map((moduleId) => {
      return hostEventBroker.requestModule<ModuleProjectStatus>(
        moduleId,
        'project.status'
      );
    })
  );
}

async function scanReadyProjectStatuses(): Promise<ProjectStatusScan> {
  const moduleIds = getReadyModuleIds();
  const results = await requestProjectStatuses(moduleIds);
  const projects: OpenModuleProject[] = [];
  const failures: string[] = [];

  results.forEach((result, index) => {
    const moduleId = moduleIds[index];

    if (result.status === 'fulfilled') {
      const projectId = typeof result.value?.projectId === 'string'
        ? result.value.projectId.trim()
        : '';
      const projectName = typeof result.value?.projectName === 'string'
        ? result.value.projectName.trim()
        : undefined;

      if (!projectId) return;
      projects.push({
        moduleId,
        projectId,
        projectName: projectName || undefined,
        dirty: result.value.dirty === true,
      });
      return;
    }

    const message = result.reason instanceof Error
      ? result.reason.message
      : 'Project status failed.';

    failures.push(`${moduleId}: ${message}`);
  });

  return { projects, failures };
}

async function scanWorldProjectStatuses(
  world: World
): Promise<ProjectStatusScan> {
  const results =
    await requestProjectStatuses(
      world.modules.map(
        (reference) =>
          reference.moduleId
      )
    );

  const projects:
    OpenModuleProject[] = [];

  const failures:
    string[] = [];

  results.forEach(
    (result, index) => {
      const reference =
        world.modules[index];

      if (
        result.status ===
        'rejected'
      ) {
        const message =
          result.reason instanceof Error
            ? result.reason.message
            : 'Project status failed.';

        failures.push(
          `${reference.moduleId}: ${message}`
        );

        return;
      }

      const projectId =
        typeof result.value
          ?.projectId === 'string'
          ? result.value.projectId.trim()
          : '';

      if (
        projectId !==
        reference.projectId
      ) {
        failures.push(
          `${reference.moduleId}: expected World Project ` +
          `${reference.projectId}, but ` +
          `${projectId || 'no Project'} is active.`
        );

        return;
      }

      projects.push({
        moduleId:
          reference.moduleId,

        projectId:
          reference.projectId,

        projectName:
          result.value.projectName,

        dirty:
          result.value.dirty ===
          true,
      });
    }
  );

  return {
    projects,
    failures,
  };
}

async function saveWorldProjects(
  world: World
) {
  const statusResults =
    await requestProjectStatuses(
      world.modules.map(
        (reference) =>
          reference.moduleId
      )
    );

  const statusFailures:
    string[] = [];

  const projectsToSave:
    World['modules'] = [];

  statusResults.forEach(
    (result, index) => {
      const reference =
        world.modules[index];

      if (
        result.status ===
        'rejected'
      ) {
        const message =
          result.reason instanceof Error
            ? result.reason.message
            : 'Project status failed.';

        statusFailures.push(
          `${reference.moduleId}: ${message}`
        );

        return;
      }

      const activeProjectId =
        typeof result.value
          ?.projectId === 'string'
          ? result.value.projectId.trim()
          : '';

      if (
        activeProjectId !==
        reference.projectId
      ) {
        statusFailures.push(
          `${reference.moduleId}: expected Project ` +
          `${reference.projectId}, but ` +
          `${activeProjectId || 'no Project'} is active.`
        );

        return;
      }

      projectsToSave.push(
        reference
      );
    }
  );

  const saveResults =
    await Promise.allSettled(
      projectsToSave.map(
        (reference) =>
          projectLifecycleService
            .saveProject(
              reference.moduleId
            )
      )
    );

  const projectSaveFailures =
    saveResults.flatMap(
      (result, index) => {
        if (
          result.status ===
          'fulfilled'
        ) {
          return [];
        }

        const moduleId =
          projectsToSave[index]
            .moduleId;

        const message =
          result.reason instanceof Error
            ? result.reason.message
            : 'Project save failed.';

        return [
          `${moduleId}: ${message}`,
        ];
      }
    );

  return {
    statusFailures,
    projectSaveFailures,
  };
}

async function saveAllProjectsAndWorld(
  world: World
): Promise<SaveAllResult>
{
  const result =
    await saveWorldProjects(
      world
    );

  const updatedWorld = captureWorldRuntimeState(world);

  await worldRepository.saveWorld(updatedWorld);

  setActiveWorld(updatedWorld);

  setWorldRuntimeDirty(false);

  return result;
}

function getSaveAllFailures(
  result: SaveAllResult
): string[] {
  return [
    ...result.statusFailures,
    ...result.projectSaveFailures,
  ];
}

async function handleSaveAll() {
  if (!activeWorld || worldSaving) return;

  const world = activeWorld;

  setFileMenuOpen(false);
  setWorldSaving(true);
  setWorldSaveNotice(null);

  try {
        const result =
      await saveAllProjectsAndWorld(
        world
      );

    const failures =
      getSaveAllFailures(
        result
      );

    if (
      failures.length > 0
    ) {
      const details =
        failures.join(' ');

      console.error(
        'Save All completed with warnings:',
        details
      );

      setWorldSaveNotice({
        kind:
          'warning',

        message:
          `Save All completed with warnings: ${details}`,
      });
    } else {
      setWorldSaveNotice({
        kind:
          'success',

        message:
          'Everything saved.',
      });
    }   
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'Save All failed.';

    console.error('Unable to complete Save All:', error);
    setWorldSaveNotice({ kind: 'error', message });
  } finally {
    setWorldSaving(false);
  }
}

async function closeOpenProjects(
  projects: OpenModuleProject[], discardChanges = false
): Promise<string[]> {
  const results = await Promise.allSettled(
    projects.map((project) => {
      const payload = discardChanges
        ? { discardChanges: true }
        : undefined;

      return hostEventBroker.requestModule(
        project.moduleId,
        'project.close',
        payload
      );
    })
  );

  return results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return [];

    const moduleId = projects[index].moduleId;
    const message = result.reason instanceof Error
      ? result.reason.message
      : 'Project close failed.';

    return [`${moduleId}: ${message}`];
  });
}

async function finishClose(
  target: CloseTarget
): Promise<void> {
  setShowCloseWorldDialog(false);
  setCloseWorldProjects([]);

  if (target === 'application')
  {
    const closing =
      await window.settingForge.window
        .closeApp();

    if (!closing) {
      throw new Error(
        'SettingForge could not close.'
      );
    }

    return;
  }

  const world =
    activeWorld;

  if (world) {
    for (
      const reference of
      world.modules
    ) {
      modulePresenceService
        .removeModule(
          reference.moduleId
        );
    }

    const worldModuleIds =
      new Set(
        world.modules.map(
          (reference) =>
            reference.moduleId
        )
      );

    setReadyModuleIds(
      (current) =>
        current.filter(
          (moduleId) =>
            !worldModuleIds.has(
              moduleId
            )
        )
    );

    setEnabledModuleIds(
      (current) =>
        current.filter(
          (moduleId) =>
            !worldModuleIds.has(
              moduleId
            )
        )
    );

    if (
      activeModuleId &&
      worldModuleIds.has(
        activeModuleId
      )
    ) {
      setActiveModuleId(
        null
      );
    }
  }
  
  occurrenceCoordinator.clearGlobalCoverage();
  occurrenceService.clearGlobal();

  setActiveWorld(null);
  setWorldRuntimeDirty(false);

  simClock.restoreWorldState(
    0,
    createDefaultSimClockSettings()
  );

  environmentService.restoreWorldState();
  celestialService.restoreWorldState();
  environmentService.setRuleset(undefined);

  overlayManager.clear();
  setActiveOverlays(overlayManager.getAllActive());
  worldLoadGenerationRef.current += 1;
  loadQueueRef.current?.clear();

  setWorldSaveNotice({
    kind:
      'success',

    message:
      'World closed.',
  });
}

function reportCloseFailures(
  failures: string[], target: CloseTarget
): void {
  const details = failures.join(' ');
  const subject = target === 'application'
    ? 'SettingForge'
    : 'World';

  console.error(`Unable to close all ${subject} projects:`, details);
  setWorldSaveNotice({
    kind: 'error',
    message: `${subject} remains open. Close failures: ${details}`,
  });
}

async function handleCloseRequest(target: CloseTarget) {
  if (target === 'world' && !activeWorld) return;
  if (worldSaving || worldClosing) return;

  setFileMenuOpen(false);
  setWorldClosing(true);
  setWorldSaveNotice(null);
  setCloseTarget(target);

  try {
    const scan =
    target === 'world' &&
    activeWorld
      ? await scanWorldProjectStatuses(
        activeWorld
      )
    : await scanReadyProjectStatuses();

    if (scan.failures.length > 0) {
      const details = scan.failures.join(' ');

      setWorldSaveNotice({
        kind: 'error',
        message: `Close cancelled. Status unavailable: ${details}`,
      });
      return;
    }

    setCloseWorldProjects(scan.projects);

    if (
      worldRuntimeDirty ||
      scan.projects.some((project) => project.dirty)
    ) 
    {
      setShowCloseWorldDialog(true);
      return;
    }

    const failures = await closeOpenProjects(scan.projects);

    if (failures.length > 0) {
      reportCloseFailures(failures, target);
      return;
    }

    await finishClose(target);
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'Unable to complete close request.';

    console.error('Unable to complete close request:', error);
    setWorldSaveNotice({ kind: 'error', message });
  } finally {
    setWorldClosing(false);
  }
}

async function handleSaveAllAndClose() {
  if (
    worldSaving ||
    worldClosing
  ) {
    return;
  }

  const world = activeWorld;

  setWorldClosing(true);

  setWorldSaveNotice(null);

  try {
    if (!world) {
      await finishClose(
        closeTarget
      );

      return;
    }

    const saveResult =
      await saveAllProjectsAndWorld(
        world
      );

    const saveFailures =
      getSaveAllFailures(
        saveResult
      );

    if (
      saveFailures.length > 0
    ) {
      const details =
        saveFailures.join(' ');

      setWorldSaveNotice({
        kind:
          'error',

        message:
          `Close cancelled. Save All failed: ${details}`,
      });

      return;
    }

    const scan =
      await scanWorldProjectStatuses(
        world
      );

    if (
      scan.failures.length > 0
    ) {
      setWorldSaveNotice({
        kind:
          'error',

        message:
          'Close cancelled. Saved projects could not be verified.',
      });

      return;
    }

    if (
      scan.projects.some(
        (project) =>
          project.dirty
      )
    ) {
      setWorldSaveNotice({
        kind:
          'error',

        message:
          'Close cancelled. Some projects remain unsaved.',
      });

      return;
    }

    const failures =
      await closeOpenProjects(
        scan.projects
      );

    if (
      failures.length > 0
    ) {
      reportCloseFailures(
        failures,
        closeTarget
      );

      return;
    }

    await finishClose(
      closeTarget
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to complete close request.';

    console.error(
      'Unable to complete close request:',
      error
    );

    setWorldSaveNotice({
      kind:
        'error',

      message,
    });
  } finally {
    setWorldClosing(
      false
    );
  }
}

async function handleDiscardAllAndClose() {
  if (worldClosing) return;

  setWorldClosing(true);
  setWorldSaveNotice(null);

  try {
    const failures = await closeOpenProjects(closeWorldProjects, true);

    if (failures.length > 0) {
      reportCloseFailures(failures, closeTarget);
      return;
    }

    await finishClose(closeTarget);
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'Unable to complete close request.';

    console.error('Unable to complete close request:', error);
    setWorldSaveNotice({ kind: 'error', message });
  } finally {
    setWorldClosing(false);
  }
}

function openAddModuleToWorld(
  moduleId: string
) {
  if (!activeWorld) {
    return;
  }

  setAddWorldModuleId(
    moduleId
  );

  setAddWorldModuleSource(
    'create'
  );

  setAddWorldModuleImportedProjectId(
    ''
  );

  setAddWorldModuleProjects(
    []
  );

  setAddWorldModuleError(
    null
  );
}

async function prepareAddModuleImport() {
  if (
    !addWorldModuleId ||
    addWorldModuleLoading
  ) {
    return;
  }

  setAddWorldModuleSource(
    'import'
  );

  setAddWorldModuleError(
    null
  );

  setAddWorldModuleLoading(
    true
  );

  try {
    const presence =
      modulePresenceService.get(
        addWorldModuleId
      );

    if (
      presence?.state !== 'ready'
    ) {
      enableRequiredModule(
        addWorldModuleId
      );

      /*
       * project.list requires a ready module.
       * Poll only for this dialog preparation;
       * actual World lifecycle still uses
       * the normal queue.
       */
      const startedAt =
        Date.now();

      while (
        modulePresenceService.get(
          addWorldModuleId
        )?.state !== 'ready'
      ) {
        if (
          Date.now() -
            startedAt >
          5000
        ) {
          throw new Error(
            'Module did not become ready.'
          );
        }

        await new Promise(
          (resolve) =>
            window.setTimeout(
              resolve,
              50
            )
        );
      }
    }

    const response =
      await projectLifecycleService
        .listProjects(
          addWorldModuleId
        );

    setAddWorldModuleProjects(
      response.projects
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to load existing Projects.';

    console.error(
      'Unable to prepare Project import:',
      error
    );

    setAddWorldModuleError(
      message
    );
  } finally {
    setAddWorldModuleLoading(
      false
    );
  }
}

async function confirmAddModuleToWorld() {
  if (
    !activeWorld ||
    !addWorldModuleId ||
    addWorldModuleLoading
  ) {
    return;
  }

  if (
    activeWorld.modules.some(
      (reference) =>
        reference.moduleId ===
        addWorldModuleId
    )
  ) {
    setAddWorldModuleError(
      'This module already belongs to the World.'
    );

    return;
  }

  if (
    addWorldModuleSource ===
      'import' &&
    !addWorldModuleImportedProjectId
  ) {
    setAddWorldModuleError(
      'Select an existing Project.'
    );

    return;
  }

  setAddWorldModuleLoading(
    true
  );

  setAddWorldModuleError(
    null
  );

  if (
    addWorldModuleSource ===
      'import'
  ) {
    try {
      const owner =
        await worldRepository
          .findProjectOwner(
            addWorldModuleId,
            addWorldModuleImportedProjectId
          );

      if (owner) {
        setAddWorldModuleError(
          `That Project already belongs to ${owner.worldName}.world.`
        );

        setAddWorldModuleLoading(
          false
        );

        return;
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to verify Project ownership.';

      setAddWorldModuleError(
        message
      );

      setAddWorldModuleLoading(
        false
      );

      return;
    }
  }

  const runId =
    `world.add-module:${crypto.randomUUID()}`;

  worldAddModuleOperationRef.current = {
    runId,
    world:
      activeWorld,
    moduleId:
      addWorldModuleId,
  };

  const queueItems:
    LoadQueueItem[] = [
    {
      id:
        crypto.randomUUID(),

      type:
        'module.load',

      moduleId:
        addWorldModuleId,
    },
  ];

  if (
    addWorldModuleSource ===
      'create'
  ) {
    queueItems.push({
      id:
        crypto.randomUUID(),

      type:
        'project.create',

      moduleId:
        addWorldModuleId,

      projectName:
        activeWorld.name,
    });
  } else {
    queueItems.push({
      id:
        crypto.randomUUID(),

      type:
        'project.rename',

      moduleId:
        addWorldModuleId,

      projectId:
        addWorldModuleImportedProjectId,

      projectName:
        activeWorld.name,
    });

    queueItems.push({
      id:
        crypto.randomUUID(),

      type:
        'project.load',

      moduleId:
        addWorldModuleId,

      projectId:
        addWorldModuleImportedProjectId,

      loadId:
        crypto.randomUUID(),
    });
  }

  loadQueueRef.current?.replace(
    {
      id:
        runId,
    },
    queueItems
  );
}

async function removeModuleFromWorld(
  moduleId: string
) {
  if (
    !activeWorld ||
    worldSaving
  ) {
    return;
  }

  const reference =
    activeWorld.modules.find(
      (candidate) =>
        candidate.moduleId ===
        moduleId
    );

  if (!reference) {
    return;
  }

  if (
    activeWorld.modules.length === 1
  ) {
    setWorldSaveNotice({
      kind:
        'error',

      message:
        'A World must contain at least one module.',
    });

    return;
  }

  const moduleName =
    moduleRegistry.get(
      moduleId
    )?.name ??
    moduleId;

  const confirmed =
    window.confirm(
      `Remove ${moduleName} from ${activeWorld.name}.world?\n\n` +
      `Its associated Project will also be deleted.`
    );

  if (!confirmed) {
    return;
  }

  setWorldSaving(
    true
  );

  setWorldSaveNotice(
    null
  );

  try {
    /*
     * Close the active Project first if this
     * module currently has that World Project open.
     */
    try {
      const status =
        await projectLifecycleService
          .getStatus(
            moduleId
          );

      if (
        status.projectId ===
        reference.projectId
      ) {
        await projectLifecycleService
          .closeProject(
            moduleId,
            true
          );
      }
    } catch (error) {
      console.warn(
        `Unable to close ${moduleId} before removal:`,
        error
      );
    }

    const deletion =
      await projectLifecycleService
        .deleteProject(
          moduleId,
          reference.projectId
        );

    if (!deletion.deleted) {
      throw new Error(
        `${moduleName} Project could not be deleted.`
      );
    }

    const updatedWorld =
      captureWorldRuntimeState({
      ...activeWorld,

      modules:
        activeWorld.modules.filter(
          (candidate) =>
            candidate.moduleId !==
            moduleId
        ),
    });

    await worldRepository.saveWorld(updatedWorld);

    setActiveWorld(updatedWorld);
    setWorldRuntimeDirty(false);
    modulePresenceService
      .removeModule(moduleId);

    setReadyModuleIds(
      (current) =>
        current.filter(
          (id) =>
            id !== moduleId
        )
    );

    setEnabledModuleIds(
      (current) =>
        current.filter(
          (id) =>
            id !== moduleId
        )
    );

    if (
      activeModuleId ===
      moduleId
    ) {
      setActiveModuleId(
        updatedWorld.modules[0]
          ?.moduleId ??
          null
      );
    }

    setWorldSaveNotice({
      kind:
        'success',

      message:
        `${moduleName} removed from ${updatedWorld.name}.world.`,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to remove module from World.';

    console.error(
      'Unable to remove module from World:',
      error
    );

    setWorldSaveNotice({
      kind:
        'error',

      message,
    });
  } finally {
    setWorldSaving(
      false
    );
  }
}

  return (
    <div className="app">
      <header className="menu-bar">
        <div
          className="menu-group"
          data-menu-group="file"
          onMouseLeave={() =>
            setFileMenuOpen(false)
          }
        >
          <button
            className="menu-item"
            onClick={() => {
              setSettingsMenuOpen(false);
              setFileMenuOpen(
                (current) => !current
              );
            }}
          >
            File
          </button>

          {fileMenuOpen && (
            <div className="dropdown-menu">
              <button
  className="dropdown-item"
  onClick={() => {
    setFileMenuOpen(false);
    handleNewWorld();
  }}
>
  New World...
</button>

<div className="dropdown-separator" />

<button
  className="dropdown-item"
  onClick={() => void handleOpenLoadWorld()}
>
  Load World...
</button>

<button
  className="dropdown-item"
  disabled={!activeWorld || worldSaving}
  onClick={() => void handleSaveAll()}
>
  Save All
</button>

<div className="dropdown-separator" />

<button
  className="dropdown-item"
  disabled={!activeWorld || worldSaving || worldClosing}
  onClick={() => void handleCloseRequest('world')}
>
  {worldClosing ? 'Closing World...' : 'Close World'}
</button>

<button
  className="dropdown-item"
  disabled={worldDeleting}
  onClick={() => void handleOpenDeleteWorld()}
>
  Delete World...
</button>

<div className="dropdown-separator" />

<button
  className="dropdown-item"
  onClick={() => {
    setFileMenuOpen(false);
    setModuleManagerOpen(true);
  }}
>
  Add / Remove Modules...
</button>

<div className="dropdown-separator" />

<button
  className="dropdown-item"
  disabled={worldSaving || worldClosing}
  onClick={() => void handleCloseRequest('application')}
>
  Close SettingForge
</button>
            </div>
          )}
        </div>
<div
  className="menu-group"
  data-menu-group="settings"
  onMouseLeave={() =>
    setSettingsMenuOpen(false)
  }
>
  <button
    className="menu-item"
    onClick={() => {
      setFileMenuOpen(false);

      setSettingsMenuOpen(
        (current) => !current
      );
    }}
  >
    Settings
  </button>

  {settingsMenuOpen && (
    <div className="dropdown-menu">
      <div className="overlay-menu-entry">
        <div className="dropdown-item overlay-menu-label">
          Ruleset
          <span>›</span>
        </div>

        <div className="dropdown-menu overlay-submenu">
          {!activeWorld && (
            <button
              type="button"
              className="dropdown-item"
              disabled
            >
              No World Open
            </button>
          )}

          {activeWorld &&
            !activeWorld.ruleset && (
              <>
                <button
                  type="button"
                  className="dropdown-item"
                  disabled
                >
                  ✓ None Assigned
                </button>

                <div className="dropdown-separator" />

                {availableRulesets.map(
                  (ruleset) => (
                    <button
                      key={
                        `${ruleset.id}@${ruleset.version}`
                      }
                      type="button"
                      className="dropdown-item"
                      onClick={() =>
                        void handleSelectRuleset(
                          ruleset.id,
                          ruleset.version
                        )
                      }
                    >
                      {ruleset.name}
                    </button>
                  )
                )}
              </>
            )}

          {activeWorld?.ruleset &&
            (() => {
              const assignedRuleset =
                rulesetRegistry.get(
                  activeWorld.ruleset.rulesetId,
                  activeWorld.ruleset.version
                );

              return (
                <button
                  type="button"
                  className="dropdown-item"
                  disabled
                >
                  ✓{' '}
                  {assignedRuleset?.name ??
                    activeWorld.ruleset.rulesetId}
                </button>
              );
            })()}
        </div>
      </div>

      <div className="overlay-menu-entry">
  <div className="dropdown-item overlay-menu-label">
    Overlays
    <span>›</span>
  </div>

  <div className="dropdown-menu overlay-submenu">
    <div className="overlay-menu-entry">
      <div className="dropdown-item overlay-menu-label">
        Overlay Font
        <span>›</span>
      </div>

      <div className="dropdown-menu overlay-submenu">
        {[
          ['Arial', 'Arial, sans-serif'],
          ['Segoe UI', '"Segoe UI", sans-serif'],
          ['Bahnschrift', 'Bahnschrift, sans-serif'],
          [
            'Bahnschrift Condensed',
            '"Bahnschrift Condensed", sans-serif',
          ],
          ['Georgia', 'Georgia, serif'],
          [
            'Times New Roman',
            '"Times New Roman", serif',
          ],          
        ].map(([label, font]) => (
          <button
            key={font}
            type="button"
            className="dropdown-item"
            onClick={() =>
              setOverlayFont(font)
            }
          >
            {overlayFont === font ? '✓ ' : ''}
            {label}
          </button>
        ))}
      </div>
    </div>

    <div className="dropdown-separator" />

{overlayRegistry.getAll().map((overlay) =>
{
    if (overlay.id === 'occurrences')
  {
    return null;
  }

  if (overlay.layout === 'fixed')
  {
    return (
      <div
        key={overlay.id}
        className="overlay-menu-entry"
      >
        <div className="dropdown-item overlay-menu-label">
          {overlay.name}
          <span>›</span>
        </div>

        <div className="dropdown-menu overlay-submenu">
        
        </div>
      </div>
    );
  }

  return (
      <div
        key={overlay.id}
        className="overlay-menu-entry"
      >
        <div className="dropdown-item overlay-menu-label">
          {overlay.name}
          <span>›</span>
        </div>

        <div className="dropdown-menu overlay-submenu">
          {!isCoreOverlay(overlay.id) && (
          <>
          <button
            type="button"
            className="dropdown-item"
            onClick={() =>
              setOverlayEnabled(
                overlay.id,
                !isOverlayEnabled(
                  overlay.id
                )
              )
            }
          >
            {isOverlayEnabled(
              overlay.id
            )
              ? '✓ '
              : ''}
            Enabled
          </button>
          <div className="dropdown-separator" />
          </>
          )}

          <div className="overlay-menu-entry">
            <div className="dropdown-item overlay-menu-label">
              Mount
              <span>›</span>
            </div>

            <div className="dropdown-menu overlay-submenu">
              {overlay.allowedMounts.map(
                (mountId) =>
                {
                  const activeOverlay =
                    overlayManager.getActive(
                      overlay.id
                    );

                  const selected =
                    activeOverlay?.mountId ===
                    mountId;

                  const occupied =
                    activeOverlays.some(
                      (candidate) =>
                        candidate.overlayId !==
                          overlay.id &&
                        candidate.mountId ===
                          mountId
                    );

                  const isExclusive =
                    mountId ===
                      'middle-left' ||
                    mountId ===
                      'middle-right';

                  const label =
                    mountId === 'middle-left'
                      ? 'Middle Left'
                      : mountId === 'middle-right'
                        ? 'Middle Right'
                        : mountId === 'bottom-left'
                          ? 'Bottom Left'
                          : mountId === 'bottom-center'
                            ? 'Bottom Center'
                            : 'Bottom Right';

                  return (
                    <button
                      key={mountId}
                      type="button"
                      className="dropdown-item"
                      disabled={
                        !isOverlayEnabled(
                          overlay.id
                        ) ||
                        (
                          isExclusive &&
                          occupied
                        )
                      }
                      onClick={() =>
                        setOverlayMount(
                          overlay.id,
                          mountId
                        )
                      }
                    >
                      {selected ? '✓ ' : ''}
                      {label}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          <div className="dropdown-separator" />

          <button
            type="button"
            className="dropdown-item"
            onClick={() => {
              setSettingsMenuOpen(
                false
              );

              if (overlay.id === 'messenger')
              {
                messenger.setSettingsOpen(
                  true
                );
              }

              if (overlay.id === 'sim-clock')
              {
                simClock.setSettingsOpen(
                  true
                );
              }

              if (overlay.id === 'environment')
              {
                setEnvironmentSettingsOpen(true);
              }

              if (overlay.id === 'celestial')
              {
                setCelestialSettingsOpen(true);
              }
            }}
          >
            Settings...
          </button>
        </div>
      </div>
      );
})}
  </div>
</div>
      <div className="dropdown-separator" />

      <button
        type="button"
        className="dropdown-item"
        onClick={() =>
        {
          setSettingsMenuOpen(false);
          setApplicationSettingsOpen(true);
        }}
      >
        Settings
      </button>
    </div>
  )}
</div>   

        {readyModules.length > 0 && (  <>
          <div className="module-menu-separator" />

          {readyModules.map((module) => (
              <button
                key={module.id}
                className={
                  activeModuleId === module.id
                    ? 'menu-item module-focus-button active'
                    : 'menu-item module-focus-button'
                }
                onClick={() =>
                  setActiveModuleId(module.id)
                  }
                >
                  {module.name}
                </button>
            ))}
          </>
        )}        
      </header>

<main className="host-workspace">
  {worldLoadError && !showLoadWorldDialog && (
    <div className="world-load-error" role="alert">
      {worldLoadError}
    </div>
  )}

  {worldSaveNotice && (
    <div
      className={`world-save-notice ${worldSaveNotice.kind}`}
      role="status"
    >
      {worldSaveNotice.message}
    </div>
  )}

  {enabledModules.map((module) => {
    const isActive =
      activeModuleId === module.id;
    const moduleEntry = resolveModuleEntry(module, import.meta.env.DEV);

    if (moduleEntry) {
      return (
        <iframe
  key={module.id}
  className={
    isActive
      ? 'module-frame active'
      : 'module-frame inactive'
  }
  src={moduleEntry}
  title={module.name}
  allow="display-capture"
  onLoad={() => {
  console.warn(
    `[ModuleMount] iframe loaded ${module.id} ${Date.now()}`
  );
}}
/>
      );
    }

    return (
      <div
        key={module.id}
        className={
          isActive
            ? 'module-placeholder active'
            : 'module-placeholder inactive'
        }
      >
        <h1>
          {module.name}
        </h1>

        <p>
          {module.description}
        </p>

        <small>
          Module version {module.version}
        </small>
      </div>
    );
  })}

  {!activeModule && (
    <div className="empty-workspace">
      <h1>
        SettingForge
      </h1>

      <p>
        Please add a module to begin.
      </p>
    </div>
  )}

    <div
      className="overlay-layer"
      style={{
        '--overlay-font-family':
          overlayFont,
      } as React.CSSProperties}
    >

  <div className="overlay-mount-bar">
    {(
      [
        'bottom-left',
        'bottom-center',
        'bottom-right',
      ] as const
    ).map((mountId) => (
      <div
        key={mountId}
        className="overlay-mount-stack"
        data-mount={mountId}
      >
        {activeOverlays
          .filter(
            (activeOverlay) =>
              activeOverlay.mountId ===
              mountId
          )
          .map((activeOverlay) =>
          {
            const overlay =
              overlayRegistry.get(
                activeOverlay.overlayId
              );

            if (!overlay)
            {
              return null;
            }

            const expanded =
              expandedBottomOverlays[
                mountId
              ] === overlay.id;

            return (
              <button
                key={overlay.id}
                type="button"
                className={
                  expanded
                    ? 'overlay-mount-tab active'
                    : 'overlay-mount-tab'
                }
                onClick={() =>
                  toggleBottomOverlay(
                    mountId,
                    overlay.id
                  )
                }
              >
                {overlay.name}
              </button>
            );
          })}
      </div>
    ))}
  </div>

  {activeOverlays.map((activeOverlay) => {
    const overlay =
      overlayRegistry.get(
        activeOverlay.overlayId
      );

    if (!overlay)
    {
      return null;
    }

        const isBottomMount =
      activeOverlay.mountId ===
        'bottom-left' ||
      activeOverlay.mountId ===
        'bottom-center' ||
      activeOverlay.mountId ===
        'bottom-right';

    if (
      isBottomMount &&
      expandedBottomOverlays[
        activeOverlay.mountId
      ] !== overlay.id
    )
    {
      return null;
    }
    
    if (overlay.id === 'messenger')
{
  return (
    <MessengerOverlay
      key={overlay.id}
      controller={messenger}
      mountId={activeOverlay.mountId}
    />
  );
}

if (overlay.id === 'sim-clock')
{
  return (
    <SimClockOverlay
      key={overlay.id}
      controller={simClock}
      mountId={activeOverlay.mountId}
    />
  );
}

const Surface = overlay.Surface;

if (!Surface)
{
  return null;
}

return (
  <Surface
    key={overlay.id}
    mountId={activeOverlay.mountId}
  />
);
  })}

{occurrenceService.isPresentationActive() && (
  <OccurrenceSurface
    controller={occurrences}
    simClock={simClock}
  />
)}
</div>
</main>


{messenger.settingsOpen && (
  <MessengerOverlay
    controller={messenger}
  />
)}

{simClock.settingsOpen && (
  <SimClockOverlay
    controller={simClock}
  />
)}

{environmentSettingsOpen && (
  <EnvironmentSettingsDialog
    onClose={() =>
      setEnvironmentSettingsOpen(false)
    }
  />
)}

{celestialSettingsOpen && (
  <CelestialSettingsDialog
    era={simClock.activeEra}
    onClose={() =>
    {
      setCelestialSettingsOpen(false);
    }}
  />
)}

{showNewWorldDialog && (
  <div className="dialog-backdrop">
    <div className="dialog">
      <h2>New World</h2>

      {worldCreateError && (
        <div
          className="dialog-error"
          role="alert"
        >
          {worldCreateError}
        </div>
      )}

      <input
        type="text"
        placeholder="World name"
        value={newWorldName}
        disabled={worldCreating}
        onChange={(event) => {
          setNewWorldName(
            event.target.value
          );

          setWorldCreateError(null);
        }}
        autoFocus
      />

      <h3>Modules</h3>

      <p>
        Select at least one module for
        this World.
      </p>

      <div className="world-module-list">
        {availableModules.map((module) => {
          const selection =
            newWorldModuleSelections.find(
              (candidate) =>
                candidate.moduleId ===
                module.id
            );

          return (
            <div
              key={module.id}
              className="world-module-option"
            >
              <label>
                <input
                  type="checkbox"
                  checked={
                    selection !==
                    undefined
                  }
                  disabled={worldCreating}
                  onChange={() => {
                    toggleNewWorldModule(
                      module.id
                    );

                    setWorldCreateError(
                      null
                    );
                  }}
                />

                {module.name}
              </label>

              {selection && (
                <div className="world-project-source">
                  <label>
                    <input
                      type="radio"
                      name={`new-world-${module.id}`}
                      checked={
                        selection.source ===
                        'create'
                      }
                      disabled={worldCreating}
                      onChange={() =>
                        setNewWorldModuleSource(
                          module.id,
                          'create'
                        )
                      }
                    />

                    Create New Project
                  </label>

                  <label>
                    <input
                      type="radio"
                      name={`new-world-${module.id}`}
                      checked={
                        selection.source ===
                        'import'
                      }
                      disabled={worldCreating}
                      onChange={() =>
                        setNewWorldModuleSource(
                          module.id,
                          'import'
                        )
                      }
                    />

                    Import Existing Project
                  </label>
                  {selection.source ===
                    'import' && (
                    <div className="world-import-project">
                      {newWorldImportLoadingModuleIds.includes(
                        module.id
                      ) ? (
                        <p>
                          Loading Projects...
                        </p>
                      ) : newWorldImportErrors[
                          module.id
                        ] ? (
                        <>
                          <p className="dialog-error">
                            {
                              newWorldImportErrors[
                                module.id
                              ]
                            }
                          </p>

                          <button
                            type="button"
                            disabled={
                              worldCreating
                            }
                            onClick={() =>
                              void loadNewWorldImportProjects(
                                module.id
                              )
                            }
                          >
                            Retry
                          </button>
                        </>
                      ) : (
                        <>
                          <select
                            value={
                              selection.importedProjectId ??
                              ''
                            }
                            disabled={
                              worldCreating
                            }
                            onChange={(
                              event
                            ) => {
                              const projectId =
                                event.target.value ||
                                undefined;

                              setNewWorldModuleSelections(
                                (current) =>
                                  current.map(
                                    (
                                      candidate
                                    ) =>
                                      candidate.moduleId ===
                                      module.id
                                        ? {
                                            ...candidate,
                                            importedProjectId:
                                              projectId,
                                          }
                                        : candidate
                                  )
                              );

                              setWorldCreateError(
                                null
                              );
                            }}
                          >
                            <option value="">
                              Select a Project...
                            </option>

                            {(
                              newWorldImportProjects[
                                module.id
                              ] ?? []
                            ).map(
                              (project) => (
                                <option
                                  key={
                                    project.projectId
                                  }
                                  value={
                                    project.projectId
                                  }
                                >
                                  {
                                    project.projectName
                                  }
                                </option>
                              )
                            )}
                          </select>

                          {(
                            newWorldImportProjects[
                              module.id
                            ] ?? []
                          ).length === 0 && (
                            <p>
                              No existing Projects
                              found.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="dialog-buttons">
        <button
          type="button"
          disabled={worldCreating}
          onClick={() => {
            setShowNewWorldDialog(false);
            setWorldCreateError(null);
          }}
        >
          Cancel
        </button>

        <button
          type="button"
          disabled={
            worldCreating ||
            !newWorldName.trim() ||
            newWorldModuleSelections.length === 0
          }
          onClick={() =>
            void handleCreateWorld()
          }
        >
          {worldCreating
            ? 'Creating...'
            : 'Create World'}
        </button>
      </div>
    </div>
  </div>
)}

{showLoadWorldDialog && (
  <div className="dialog-backdrop">
    <div className="dialog">
      <h2>Load World</h2>

      {worldLoadError && (
        <div className="dialog-error" role="alert">
          {worldLoadError}
        </div>
      )}

      {worldListLoading ? (
        <p>Loading saved Worlds...</p>
      ) : savedWorlds.length === 0 ? (
        <p>No saved Worlds found.</p>
      ) : (
        <div className="world-list">
          {savedWorlds.map((world) => (
            <button
              key={world.id}
              type="button"
              disabled={loadingWorldId !== null}
              onClick={() => void handleLoadWorld(world.id)}
            >
              {loadingWorldId === world.id
                ? `Loading ${world.name}...`
                : world.name}
            </button>
          ))}
        </div>
      )}

      <div className="dialog-buttons">
        <button
          type="button"
          disabled={loadingWorldId !== null}
          onClick={() => setShowLoadWorldDialog(false)}
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
)}

{showDeleteWorldDialog && (
  <div className="dialog-backdrop">
    <div className="dialog">
      <h2>Delete World</h2>

      {worldDeleteError && (
        <div className="dialog-error" role="alert">
          {worldDeleteError}
        </div>
      )}

      {worldDeleteMessage && !worldPendingDelete && (
        <div className="dialog-success" role="status">
          {worldDeleteMessage}
        </div>
      )}

      {worldPendingDelete ? (
        <>
          <p>Delete "{worldPendingDelete.name}.world"?</p>

          <p>
  This permanently deletes the World and all Projects
  associated with it. This cannot be undone.
</p>

          <div className="dialog-buttons">
            <button
              type="button"
              disabled={worldDeleting}
              onClick={() => void handleDeleteWorld()}
            >
              {worldDeleting ? 'Deleting...' : 'Delete World and Projects'}
            </button>

            <button
              type="button"
              disabled={worldDeleting}
              onClick={() => setWorldPendingDelete(null)}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          {worldListLoading ? (
            <p>Loading saved Worlds...</p>
          ) : savedWorlds.length === 0 ? (
            <p>No saved Worlds found.</p>
          ) : (
            <div className="world-list">
              {savedWorlds.map((world) => (
                <button
                  key={world.id}
                  type="button"
                  onClick={() => setWorldPendingDelete(world)}
                >
                  {world.name}
                </button>
              ))}
            </div>
          )}

          <div className="dialog-buttons">
            <button
              type="button"
              onClick={() => setShowDeleteWorldDialog(false)}
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  </div>
)}

{showCloseWorldDialog && (
  <div className="dialog-backdrop">
    <div className="dialog">
      <h2>
        Save changes before closing {closeTarget === 'application'
          ? 'SettingForge'
          : 'World'}?
      </h2>

      <p>Unsaved changes:</p>

      <ul className="world-unsaved-list">
        {activeWorld && (
          <li>{activeWorld.name}.world</li>
        )}

        {closeWorldProjects
          .filter((project) => project.dirty)
          .map((project) => {
            const module = moduleRegistry.get(project.moduleId);
            const moduleName = module?.name ?? project.moduleId;
            const projectName = project.projectName ?? 'Open Project';

            return (
              <li key={project.moduleId}>
                {moduleName} — {projectName}
              </li>
            );
          })}
      </ul>

      {worldSaveNotice && (
        <div className="dialog-error" role="alert">
          {worldSaveNotice.message}
        </div>
      )}

      <div className="dialog-buttons">
        <button
          type="button"
          disabled={worldClosing}
          onClick={() => void handleSaveAllAndClose()}
        >
          Save All
        </button>

        <button
          type="button"
          disabled={worldClosing}
          onClick={() => void handleDiscardAllAndClose()}
        >
          Discard All
        </button>

        <button
          type="button"
          disabled={worldClosing}
          onClick={() => {
            setShowCloseWorldDialog(false);
            setCloseWorldProjects([]);
            setWorldSaveNotice(null);
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
)}

{addWorldModuleId && activeWorld && (
  <div className="dialog-backdrop">
    <div className="dialog">
      <h2>
        Add {
          moduleRegistry.get(
            addWorldModuleId
          )?.name ??
          addWorldModuleId
        }
      </h2>

      <p>
        Add this module to{' '}
        <strong>
          {activeWorld.name}.world
        </strong>
      </p>

      {addWorldModuleError && (
        <div
          className="dialog-error"
          role="alert"
        >
          {addWorldModuleError}
        </div>
      )}

      <div className="world-project-source">
        <label>
          <input
            type="radio"
            checked={
              addWorldModuleSource ===
              'create'
            }
            disabled={
              addWorldModuleLoading
            }
            onChange={() => {
              setAddWorldModuleSource(
                'create'
              );

              setAddWorldModuleImportedProjectId(
                ''
              );

              setAddWorldModuleError(
                null
              );
            }}
          />

          Create New Project
        </label>

        <label>
          <input
            type="radio"
            checked={
              addWorldModuleSource ===
              'import'
            }
            disabled={
              addWorldModuleLoading
            }
            onChange={() =>
              void prepareAddModuleImport()
            }
          />

          Import Existing Project
        </label>
      </div>

      {addWorldModuleSource ===
        'import' && (
        <div className="world-import-project">
          {addWorldModuleLoading ? (
            <p>
              Loading Projects...
            </p>
          ) : (
            <>
              <select
                value={
                  addWorldModuleImportedProjectId
                }
                onChange={(event) => {
                  setAddWorldModuleImportedProjectId(
                    event.target.value
                  );

                  setAddWorldModuleError(
                    null
                  );
                }}
              >
                <option value="">
                  Select a Project...
                </option>

                {addWorldModuleProjects.map(
                  (project) => (
                    <option
                      key={
                        project.projectId
                      }
                      value={
                        project.projectId
                      }
                    >
                      {
                        project.projectName
                      }
                    </option>
                  )
                )}
              </select>

              {addWorldModuleProjects.length ===
                0 && (
                <p>
                  No existing Projects
                  found.
                </p>
              )}
            </>
          )}
        </div>
      )}

      <div className="dialog-buttons">
        <button
          type="button"
          disabled={
            addWorldModuleLoading
          }
          onClick={() => {
            setAddWorldModuleId(
              null
            );

            setAddWorldModuleProjects(
              []
            );

            setAddWorldModuleError(
              null
            );
          }}
        >
          Cancel
        </button>

        <button
          type="button"
          disabled={
            addWorldModuleLoading ||
            (
              addWorldModuleSource ===
                'import' &&
              !addWorldModuleImportedProjectId
            )
          }
          onClick={() =>
            void confirmAddModuleToWorld()
          }
        >
          {addWorldModuleLoading
            ? 'Adding...'
            : 'Add Module'}
        </button>
      </div>
    </div>
  </div>
)}

{applicationSettingsOpen && (
  <div className="dialog-backdrop">
    <div className="dialog">
      <h2>Settings</h2>

      <label>
        <input
          type="checkbox"
          checked={fullScreen}
          onChange={() =>
            void handleFullScreenChange()
          }
        />

        Full Screen
      </label>

      <div className="dialog-buttons">
        <button
          onClick={() =>
            setApplicationSettingsOpen(false)
          }
        >
          Close
        </button>
      </div>
    </div>
  </div>
)}

{moduleManagerOpen && (
  <div className="dialog-backdrop">
    <div className="dialog module-manager-dialog">
      <h2>Add / Remove Modules</h2>

      <div className="module-list">
        {availableModules.map((module) => {
          const included =
  activeWorld?.modules.some(
    (reference) =>
      reference.moduleId ===
      module.id
  ) ?? false;

          return (
            <div
              key={module.id}
              className="module-list-item"
            >
              <div className="module-information">
                <strong>{module.name}</strong>

                <span>
                  {module.description}
                </span>

                <small>
                  Version {module.version}
                </small>
              </div>

              <button
  disabled={
    !activeWorld ||
    worldSaving
  }
  onClick={() => {
    if (included) {
      void removeModuleFromWorld(module.id);
      return;
    }

    openAddModuleToWorld(module.id);
  }}
>
  {included
    ? 'Remove'
    : 'Add'}
</button>
            </div>
          );
        })}
      </div>

      <div className="dialog-buttons">
        <button
          onClick={() =>
            setModuleManagerOpen(false)
          }
        >
          Close
        </button>
      </div>
    </div>
  </div>
)}
    </div>
  );
}

export default App;
