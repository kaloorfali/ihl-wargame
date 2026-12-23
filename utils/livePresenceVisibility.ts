import type { LivePresenceVisibility } from '../types';
import { normalizeLivePresenceVisibility } from './presenterSettingsUtils';

export interface LivePresenceSubject {
    odUserId: string;
    teamId?: string;
    visible?: boolean;
    timestamp?: number;
    isPresenter?: boolean;
}

export interface LivePresenceViewerContext {
    myUserId?: string;
    myTeamId?: string;
    isPresenter?: boolean;
    includeSelf?: boolean;
    now?: number;
    staleAfterMs?: number;
}

export function shouldShowLivePresenceSubject(
    subject: LivePresenceSubject,
    visibility: LivePresenceVisibility,
    context: LivePresenceViewerContext = {}
): boolean {
    if (subject.visible === false) return false;

    const now = context.now ?? Date.now();
    if (
        typeof subject.timestamp === 'number'
        && typeof context.staleAfterMs === 'number'
        && context.staleAfterMs > 0
        && now - subject.timestamp > context.staleAfterMs
    ) {
        return false;
    }

    const isSelf = Boolean(context.myUserId && subject.odUserId === context.myUserId);
    if (isSelf) return context.includeSelf === true;

    if (context.isPresenter) {
        if (subject.isPresenter) {
            return false;
        }

        switch (visibility) {
            case 'presenter_only':
            case 'team_and_presenter':
            case 'everyone':
                return true;
            case 'team':
            case 'everyone_except_presenter':
                return false;
            default:
                return shouldShowLivePresenceSubject(
                    subject,
                    normalizeLivePresenceVisibility(visibility, 'everyone'),
                    context
                );
        }
    }

    if (subject.isPresenter) {
        return visibility === 'team_and_presenter' || visibility === 'everyone';
    }

    switch (visibility) {
        case 'presenter_only':
            return false;
        case 'team':
        case 'team_and_presenter':
            return Boolean(context.myTeamId && subject.teamId && subject.teamId === context.myTeamId);
        case 'everyone':
        case 'everyone_except_presenter':
            return true;
        default:
            return shouldShowLivePresenceSubject(
                subject,
                normalizeLivePresenceVisibility(visibility, 'everyone'),
                context
            );
    }
}

export function limitLivePresenceSubjects<T extends LivePresenceSubject>(
    subjects: T[],
    maxVisible: number | undefined,
    context: Pick<LivePresenceViewerContext, 'myUserId'> = {}
): T[] {
    if (!Number.isFinite(maxVisible) || typeof maxVisible !== 'number') {
        return subjects;
    }

    const limit = Math.max(1, Math.floor(maxVisible));
    if (subjects.length <= limit) {
        return subjects;
    }

    return [...subjects]
        .sort((a, b) => {
            const aSelf = Boolean(context.myUserId && a.odUserId === context.myUserId);
            const bSelf = Boolean(context.myUserId && b.odUserId === context.myUserId);
            if (aSelf !== bSelf) return aSelf ? -1 : 1;

            const aPresenter = a.isPresenter === true;
            const bPresenter = b.isPresenter === true;
            if (aPresenter !== bPresenter) return aPresenter ? -1 : 1;

            const timestampDiff = (b.timestamp ?? 0) - (a.timestamp ?? 0);
            if (timestampDiff !== 0) return timestampDiff;

            return a.odUserId.localeCompare(b.odUserId);
        })
        .slice(0, limit);
}
