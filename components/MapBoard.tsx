import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import MapViewport from './map/MapViewport';
import MapBoardOverlayChrome from './map/MapBoardOverlayChrome';
import MapEngineOverlayChrome from './map/MapEngineOverlayChrome';
import MapEngineOverlayScene from './map/MapEngineOverlayScene';
import { getMapViewportRegistryEntry } from './map/mapViewportRegistry';
import type { WorldPointerDetail } from './map/mapViewportTypes';
import { useMapBoardController } from '../hooks/useMapBoardController';
import { useMapEngineOverlayInteractionsController } from '../hooks/useMapEngineOverlayInteractionsController';
import { useMapPlatformV2 } from '../hooks/useMapPlatformV2';
import type { MapBoardProps, MapBoardRef } from './map/mapBoardTypes';
import type { CameraState, Position, ScenarioMapItemType } from '../types';
import { setSingleSelection } from '../utils/selection';
import { getNextTemporaryMarkExpiry, removeExpiredTemporaryMarks } from '../utils/temporaryMarks';
import {
    getBuildingClassificationColor,
    isRenderableMapFeatureBuildingClassification,
} from '../utils/buildingClassification';

export type { MapBoardRef } from './map/mapBoardTypes';

const MapBoard = forwardRef<MapBoardRef, MapBoardProps>((props, ref) => {
    const {
        engineAdapterRef,
        activeEngineAdapter,
        currentCamera,
        currentBounds,
        colorPickerOpen,
        setColorPickerOpen,
        contextMenu,
        setContextMenu,
        quickActionMenu,
        setQuickActionMenu,
        pendingLink,
        setPendingLink,
        clipboardDialog,
        hiddenFactions,
        toggleFactionVisibility,
        visibleUnits,
        visibleArrows,
        activeSiteCategoriesSet,
        unitsById,
        handleCloseContextMenu,
        handleEngineReady,
        overlaySceneRef,
        handleCameraChange,
        handleCameraMove,
        handleBoundsChange,
        tileUrl,
        labelTileUrl,
        styleUrl,
        bgColor,
        showTiles,
        mapFilter,
        handleSceneItemClick,
        handleSaveLabel,
        handleDeleteContextMenuTarget,
        handleUpdateZoneColor,
        handleToggleImageLock,
        handleUpdateImageOpacity,
        handleResizeImage,
        handleEnterPendingLink,
        handleAddText,
        handleUpdateZone,
        handleUpdateArrow,
        handleUpdateImage,
        handleUpdateAnnotation,
        handleUpdateUnitPositionAt,
        handleUpdateRulerAt,
        handleDeleteSelection,
        handleClipboardDialogToggleType,
        handleClipboardDialogSelectAll,
        handleClipboardDialogClearAll,
        handleClipboardDialogCancel,
        handleClipboardDialogConfirm,
        openMapContextMenu,
        openSceneContextMenu,
        handleQuickAction,
        handleCompletePendingLinkToLocation,
        handleDrop,
        handleAddUnit,
        handleAddArrow,
        handleAddRuler,
        handleAddZone,
        handleAddBuildingClassification,
        handleUpsertBuildingClassifications,
        handleAddDrawing,
        handleAddAnnotation,
        measureDistanceMeters,
    } = useMapBoardController(props);

    const handleDeleteRuler = useCallback((rulerId: string) => {
        handleDeleteContextMenuTarget('RULER', rulerId);
    }, [handleDeleteContextMenuTarget]);

    const {
        state,
        onUpdateState,
        toolMode,
        selection,
        unitDefinitions,
        onSelect,
        symbolSize,
        arrowThickness,
        showLabels,
        showUnitLabels,
        showStatus,
        showGrid,
        snapToGrid,
        symbolStandard = 'MIL-STD-2525',
        onNavigateSlide,
        canPrevPhase,
        canNextPhase,
        currentPhaseIndex,
        phaseCount,
        colorMode,
        mapTheme,
        uiTheme = 'DARK',
        leftPanelOpen,
        rightPanelOpen,
        bottomPanelOpen,
        scaledLeftWidth,
        scaledRightWidth,
        scaledBottomHeight,
        forcedView,
        onPointerMove,
        isPresenting,
        laserPointer,
        viewerAnnotations = [],
        viewerId,
        onAnnotationRemove,
        onAnnotationAnswer,
        onAnnotationAnswerRemove,
        canAnswerQuestion,
        isPresenter,
        onMapClick,
        tempShapes = [],
        onUpdateTempShapes,
        lintResults = [],
        protectedSites = [],
        activeSiteCategories = [],
        onToggleSiteCategory,
        activeArrowType,
        activeArrowPathMode,
        showMapLayerControls = true,
        participantCursors = [],
        cursorSettings,
        participantLocations = [],
        locationSettings,
        myUserId,
        myTeamId,
        onViewerCursorMove,
        showMapControls = true,
        showLegend = true,
        mapTerrainEnabled = false,
        mapTerrainDemProvider = 'MAPTERHORN',
        onSetMapTerrainEnabled,
        mapBuildingsEnabled = false,
        onSetMapBuildingsEnabled,
        mapGlobeEnabled = false,
        onSetMapGlobeEnabled,
        mapSkyEnabled = false,
        onSetMapSkyEnabled,
        mapMaritimeZones,
        onToggleMaritimeZone,
        factions,
    } = props;

    useEffect(() => {
        const nextExpiry = getNextTemporaryMarkExpiry(state);
        if (nextExpiry === null) {
            return undefined;
        }

        const removeExpiredMarks = () => {
            const nextState = removeExpiredTemporaryMarks(state);
            if (nextState !== state) {
                onUpdateState(nextState);
            }
        };

        const delay = Math.max(0, nextExpiry - Date.now()) + 25;
        const timeoutId = window.setTimeout(removeExpiredMarks, delay);
        return () => window.clearTimeout(timeoutId);
    }, [onUpdateState, state]);

    const requestedEngineId = props.mapEngine ?? 'maplibre-3d';
    const effectiveEngineId = activeEngineAdapter?.id ?? requestedEngineId;
    const activeEngineEntry = getMapViewportRegistryEntry(effectiveEngineId);
    const visibleUnitIds = useMemo(() => visibleUnits.map((unit) => unit.id), [visibleUnits]);
    const visibleArrowIds = useMemo(() => visibleArrows.map((arrow) => arrow.id), [visibleArrows]);
    const mapPlatformV2 = useMapPlatformV2({
        state,
        engineId: effectiveEngineId,
        gridType: props.gridType,
        gridSize: props.gridSize,
        gridSnapAnchor: props.gridSnapAnchor,
        snapToGrid: props.snapToGrid,
        camera: currentCamera,
        visibleUnitIds,
        visibleArrowIds,
    });

    const interactionsProps = useMemo(() => ({
        ...props,
        units: visibleUnits,
        onAddUnit: handleAddUnit,
        onAddArrow: handleAddArrow,
        onAddRuler: handleAddRuler,
        onAddZone: handleAddZone,
        onAddBuildingClassification: handleAddBuildingClassification,
        onUpsertBuildingClassifications: handleUpsertBuildingClassifications,
        onAddDrawing: handleAddDrawing,
        onAddAnnotation: handleAddAnnotation,
        onUpdateTempShapes,
        tempShapes,
        onClearSelection: () => onSelect(null),
        onSetSelectionIds: (type: ScenarioMapItemType, ids: string[]) => onSelect(setSingleSelection(type, ids)),
        onCloseContextMenu: handleCloseContextMenu,
        isContextMenuOpen: !!contextMenu,
        snapToGrid,
        symbolStandard,
        onOpenQuickMenu: (x: number, y: number, latlng: Position, sourceId: string) => setQuickActionMenu({ x, y, latlng, sourceUnitId: sourceId }),
        activeArrowType,
        activeArrowPathMode,
        pendingLink,
        onCancelPendingLink: () => setPendingLink(null),
        onCompletePendingLinkToLocation: handleCompletePendingLinkToLocation,
    }), [
        activeArrowType,
        activeArrowPathMode,
        contextMenu,
        handleAddAnnotation,
        handleAddArrow,
        handleAddDrawing,
        handleAddRuler,
        handleAddUnit,
        handleAddZone,
        handleAddBuildingClassification,
        handleUpsertBuildingClassifications,
        handleCloseContextMenu,
        handleCompletePendingLinkToLocation,
        snapToGrid,
        onSelect,
        onUpdateTempShapes,
        pendingLink,
        props,
        setQuickActionMenu,
        setPendingLink,
        symbolStandard,
        tempShapes,
        visibleUnits,
    ]);

    const {
        previewState: overlayPreviewState,
        handlePointerDown: handleOverlayPointerDown,
        handlePointerMove: handleOverlayPointerMove,
        handlePointerUp: handleOverlayPointerUp,
        handleClick: handleOverlayClick,
    } = useMapEngineOverlayInteractionsController(
        activeEngineAdapter,
        interactionsProps,
    );

    const classifiedBuildings = useMemo(() => (
        (state.buildingClassifications ?? [])
            .filter((building) => (
                building.source !== 'MANUAL'
                && Boolean(building.sourceFeatureId)
                && isRenderableMapFeatureBuildingClassification(building)
            ))
            .map((building) => ({
                id: building.id,
                footprint: building.footprint,
                footprints: building.footprints,
                color: getBuildingClassificationColor(building, factions, colorMode, mapTheme),
                heightMeters: building.heightMeters,
                baseMeters: building.baseMeters,
                extrude: building.source !== 'MANUAL',
            }))
    ), [colorMode, factions, mapTheme, state.buildingClassifications]);

    const handleOverlayWorldPointerDown = useCallback((position: Position, detail: WorldPointerDetail) => (
        handleOverlayPointerDown(position, detail)
    ), [handleOverlayPointerDown]);

    const handleOverlayWorldPointerMove = useCallback((position: Position | null) => {
        onViewerCursorMove?.(position);
        handleOverlayPointerMove(position);
    }, [handleOverlayPointerMove, onViewerCursorMove]);

    const handleOverlayPresencePointerMove = useCallback((position: Position | null) => {
        onPointerMove?.(position);
        onViewerCursorMove?.(position);
    }, [onPointerMove, onViewerCursorMove]);

    const handleOverlayWorldPointerUp = useCallback((position: Position | null, detail?: WorldPointerDetail) => {
        handleOverlayPointerUp(position, detail);
    }, [handleOverlayPointerUp]);

    const handleOverlayWorldClick = useCallback((position: Position, detail: WorldPointerDetail) => {
        onMapClick?.(position);
        handleOverlayClick(position, detail);
    }, [handleOverlayClick, onMapClick]);

    const handleOverlayWorldContextMenu = useCallback((position: Position, detail: WorldPointerDetail) => {
        handleCloseContextMenu();
        openMapContextMenu(detail.localX, detail.localY, position);
    }, [handleCloseContextMenu, openMapContextMenu]);

    // A view that was asked for while the map was still loading.
    const pendingCameraRef = useRef<CameraState | null>(null);
    useEffect(() => {
        if (!activeEngineAdapter || !pendingCameraRef.current) return;
        activeEngineAdapter.setCamera(pendingCameraRef.current);
        pendingCameraRef.current = null;
    }, [activeEngineAdapter]);

    useImperativeHandle(ref, () => ({
        screenToLatLng: (screenX, screenY) => engineAdapterRef.current?.screenToWorld(screenX, screenY) ?? null,
        setView: (center, zoom, camera) => {
            const nextCamera = camera ? { ...camera, center, zoom } : { center, zoom };
            if (engineAdapterRef.current) {
                engineAdapterRef.current.setCamera(nextCamera);
            } else {
                pendingCameraRef.current = nextCamera;
            }
        },
        getEngineAdapter: () => engineAdapterRef.current,
        getMapDocumentV2: () => mapPlatformV2.document,
        getSceneGraphV2: () => mapPlatformV2.sceneGraph,
        getEngineCapabilities: () => activeEngineEntry.capabilities,
    }), [activeEngineEntry.capabilities, engineAdapterRef, mapPlatformV2.document, mapPlatformV2.sceneGraph]);

    // The map reaches in under the panels, so tell its credits (globals.css) where the visible part begins.
    const creditInsets = {
        '--map-inset-left': `${leftPanelOpen ? scaledLeftWidth ?? 256 : 0}px`,
        '--map-inset-bottom': `${bottomPanelOpen ? scaledBottomHeight ?? 192 : 0}px`,
    } as React.CSSProperties;

    return (
        <div className="w-full h-full relative" style={creditInsets} onDrop={handleDrop} onDragOver={(e) => e.preventDefault()}>
            <MapViewport
                engineId={props.mapEngine}
                tileUrl={tileUrl}
                labelTileUrl={labelTileUrl}
                styleUrl={styleUrl}
                backgroundColor={bgColor}
                mapFilter={mapFilter}
                showTiles={showTiles}
                showMapLabels={props.showMapLabels}
                mapTheme={mapTheme}
                mapTerrainEnabled={mapTerrainEnabled}
                mapTerrainDemProvider={mapTerrainDemProvider}
                mapBuildingsEnabled={mapBuildingsEnabled}
                classifiedBuildings={classifiedBuildings}
                mapGlobeEnabled={mapGlobeEnabled}
                mapSkyEnabled={mapSkyEnabled}
                mapMaritimeZones={mapMaritimeZones}
                initialView={currentCamera ?? undefined}
                onCameraChange={handleCameraChange}
                onCameraMove={handleCameraMove}
                onBoundsChange={handleBoundsChange}
                forcedView={forcedView}
                onNavigateSlide={onNavigateSlide}
                onPointerMove={onPointerMove}
                onWorldPointerDown={handleOverlayWorldPointerDown}
                onWorldPointerMove={handleOverlayWorldPointerMove}
                onWorldPointerUp={handleOverlayWorldPointerUp}
                onWorldClick={handleOverlayWorldClick}
                onWorldContextMenu={handleOverlayWorldContextMenu}
                isPresenting={isPresenting}
                onEngineReady={handleEngineReady}
            />

            <MapEngineOverlayScene
                rootRef={overlaySceneRef}
                adapter={activeEngineAdapter}
                documentV2={mapPlatformV2.document}
                sceneGraphV2={mapPlatformV2.sceneGraph}
                state={{
                    units: state.units,
                    arrows: state.arrows,
                    annotations: state.annotations,
                    rulers: state.rulers,
                    drawings: state.drawings,
                    mapImages: state.mapImages,
                    zones: state.zones,
                    buildingClassifications: state.buildingClassifications ?? [],
                }}
                toolMode={toolMode}
                selection={selection}
                tempShapes={tempShapes}
                lintResults={lintResults}
                protectedSites={protectedSites}
                activeSiteCategoriesSet={activeSiteCategoriesSet}
                visibleArrows={visibleArrows}
                visibleUnits={visibleUnits}
                unitsById={unitsById}
                symbolSize={symbolSize}
                arrowThickness={arrowThickness}
                showLabels={showLabels}
                showUnitLabels={showUnitLabels}
                showStatus={showStatus}
                symbolStandard={symbolStandard}
                colorMode={colorMode}
                mapTheme={mapTheme}
                gridType={props.gridType}
                gridSize={props.gridSize}
                showGrid={showGrid}
                factions={factions}
                unitDefinitions={unitDefinitions}
                pendingLink={pendingLink}
                laserPointer={laserPointer}
                participantCursors={participantCursors}
                cursorSettings={cursorSettings}
                participantLocations={participantLocations}
                locationSettings={locationSettings}
                myUserId={myUserId}
                myTeamId={myTeamId}
                viewerAnnotations={viewerAnnotations}
                viewerId={viewerId}
                isPresenting={isPresenting}
                isPresenter={isPresenter}
                forcedView={!!forcedView}
                onPointerMove={handleOverlayPresencePointerMove}
                onAnnotationRemove={onAnnotationRemove}
                onAnnotationAnswer={onAnnotationAnswer}
                onAnnotationAnswerRemove={onAnnotationAnswerRemove}
                canAnswerQuestion={canAnswerQuestion}
                interactionProps={interactionsProps}
                previewState={overlayPreviewState}
                measureDistanceMeters={measureDistanceMeters}
                onItemClick={handleSceneItemClick}
                onOpenItemContextMenu={openSceneContextMenu}
                onUpdateZone={handleUpdateZone}
                onUpdateArrow={handleUpdateArrow}
                onUpdateImage={handleUpdateImage}
                onUpdateAnnotation={handleUpdateAnnotation}
                onUpdateUnitPosition={handleUpdateUnitPositionAt}
                onUpdateRuler={handleUpdateRulerAt}
                onDeleteRuler={handleDeleteRuler}
            />

            <MapEngineOverlayChrome
                adapter={activeEngineAdapter}
                currentCamera={currentCamera}
                currentBounds={currentBounds}
                forcedView={forcedView}
                leftPanelOpen={leftPanelOpen}
                rightPanelOpen={rightPanelOpen}
                bottomPanelOpen={bottomPanelOpen}
                scaledLeftWidth={scaledLeftWidth}
                scaledRightWidth={scaledRightWidth}
                scaledBottomHeight={scaledBottomHeight}
                uiTheme={uiTheme}
                showMapControls={showMapControls}
                showMapLayerControls={showMapLayerControls}
                showLegend={showLegend}
                colorMode={colorMode}
                mapTheme={mapTheme}
                factions={factions}
                hiddenFactions={hiddenFactions}
                onToggleFactionVisibility={toggleFactionVisibility}
                activeSiteCategories={activeSiteCategories}
                onToggleSiteCategory={onToggleSiteCategory}
                mapTerrainEnabled={mapTerrainEnabled}
                onSetMapTerrainEnabled={onSetMapTerrainEnabled}
                mapBuildingsEnabled={mapBuildingsEnabled}
                onSetMapBuildingsEnabled={onSetMapBuildingsEnabled}
                mapGlobeEnabled={mapGlobeEnabled}
                onSetMapGlobeEnabled={onSetMapGlobeEnabled}
                mapSkyEnabled={mapSkyEnabled}
                onSetMapSkyEnabled={onSetMapSkyEnabled}
                mapMaritimeZones={mapMaritimeZones}
                onToggleMaritimeZone={onToggleMaritimeZone}
                onNavigatePhase={onNavigateSlide}
                canPrevPhase={canPrevPhase}
                canNextPhase={canNextPhase}
                currentPhaseIndex={currentPhaseIndex}
                phaseCount={phaseCount}
            />

            <MapBoardOverlayChrome
                quickActionMenu={quickActionMenu}
                pendingLink={pendingLink}
                contextMenu={contextMenu}
                clipboardDialog={clipboardDialog}
                selection={selection}
                state={state}
                viewerId={viewerId}
                isPresenter={isPresenter}
                forcedView={!!forcedView}
                colorPickerOpen={colorPickerOpen}
                onCloseQuickActionMenu={() => setQuickActionMenu(null)}
                onQuickActionMove={() => handleQuickAction('MOVEMENT')}
                onQuickActionAttack={() => handleQuickAction('ATTACK')}
                onCancelPendingLink={() => setPendingLink(null)}
                onSetColorPickerOpen={setColorPickerOpen}
                onSetContextMenu={setContextMenu}
                onDeleteSelection={handleDeleteSelection}
                onClipboardDialogToggleType={handleClipboardDialogToggleType}
                onClipboardDialogSelectAll={handleClipboardDialogSelectAll}
                onClipboardDialogClearAll={handleClipboardDialogClearAll}
                onClipboardDialogCancel={handleClipboardDialogCancel}
                onClipboardDialogConfirm={handleClipboardDialogConfirm}
                onDeleteTarget={handleDeleteContextMenuTarget}
                onSaveLabel={handleSaveLabel}
                onAddText={handleAddText}
                onEnterPendingLink={handleEnterPendingLink}
                onUpdateZoneColor={handleUpdateZoneColor}
                onToggleImageLock={handleToggleImageLock}
                onUpdateImageOpacity={handleUpdateImageOpacity}
                onResizeImage={handleResizeImage}
            />
        </div>
    );
});

export default React.memo(MapBoard);
