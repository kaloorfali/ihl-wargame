import { describe, expect, it } from 'vitest';
import type { LivePresenceSubject } from './livePresenceVisibility';
import { limitLivePresenceSubjects, shouldShowLivePresenceSubject } from './livePresenceVisibility';

const teammate: LivePresenceSubject = {
    odUserId: 'viewer-2',
    teamId: 'alpha',
    visible: true,
    timestamp: 1000,
};

const otherTeam: LivePresenceSubject = {
    odUserId: 'viewer-3',
    teamId: 'bravo',
    visible: true,
    timestamp: 1000,
};

const presenter: LivePresenceSubject = {
    odUserId: 'presenter',
    isPresenter: true,
    visible: true,
    timestamp: 1000,
};

describe('livePresenceVisibility', () => {
    it('applies presenter-side visibility presets distinctly', () => {
        expect(shouldShowLivePresenceSubject(teammate, 'presenter_only', { isPresenter: true, now: 1000 })).toBe(true);
        expect(shouldShowLivePresenceSubject(otherTeam, 'team', { isPresenter: true, now: 1000 })).toBe(false);
        expect(shouldShowLivePresenceSubject(otherTeam, 'team_and_presenter', { isPresenter: true, now: 1000 })).toBe(true);
        expect(shouldShowLivePresenceSubject(presenter, 'everyone', { isPresenter: true, now: 1000 })).toBe(false);
        expect(shouldShowLivePresenceSubject(otherTeam, 'everyone_except_presenter', { isPresenter: true, now: 1000 })).toBe(false);
    });

    it('applies team and presenter cursor presets for viewers', () => {
        const context = { myUserId: 'viewer-1', myTeamId: 'alpha', now: 1000 };

        expect(shouldShowLivePresenceSubject(teammate, 'team', context)).toBe(true);
        expect(shouldShowLivePresenceSubject(otherTeam, 'team', context)).toBe(false);
        expect(shouldShowLivePresenceSubject(presenter, 'team', context)).toBe(false);
        expect(shouldShowLivePresenceSubject(presenter, 'team_and_presenter', context)).toBe(true);
    });

    it('supports everyone except presenter and stale filtering', () => {
        const context = { myUserId: 'viewer-1', myTeamId: 'alpha', now: 5000, staleAfterMs: 3000 };

        expect(shouldShowLivePresenceSubject(otherTeam, 'everyone_except_presenter', { ...context, now: 1000 })).toBe(true);
        expect(shouldShowLivePresenceSubject(presenter, 'everyone_except_presenter', { ...context, now: 1000 })).toBe(false);
        expect(shouldShowLivePresenceSubject(teammate, 'everyone', context)).toBe(false);
    });

    it('hides self unless explicitly included', () => {
        const self: LivePresenceSubject = { ...teammate, odUserId: 'viewer-1' };
        expect(shouldShowLivePresenceSubject(self, 'everyone', { myUserId: 'viewer-1' })).toBe(false);
        expect(shouldShowLivePresenceSubject(self, 'everyone', { myUserId: 'viewer-1', includeSelf: true })).toBe(true);
    });

    it('limits dense live presence lists while keeping self and newest subjects', () => {
        const self: LivePresenceSubject = { odUserId: 'viewer-1', visible: true, timestamp: 10 };
        const old: LivePresenceSubject = { odUserId: 'viewer-2', visible: true, timestamp: 20 };
        const newest: LivePresenceSubject = { odUserId: 'viewer-3', visible: true, timestamp: 30 };

        expect(limitLivePresenceSubjects([old, newest, self], 2, { myUserId: 'viewer-1' }))
            .toEqual([self, newest]);
    });
});
