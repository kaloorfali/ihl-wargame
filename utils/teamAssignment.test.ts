import { describe, expect, it } from 'vitest';
import { assignTeamMembers } from './teamAssignment';
import type { TeamSettings } from '../types';

const settings: TeamSettings = {
    enabled: true,
    autoAssign: true,
    allowTeamSwitch: true,
    viewerListVisibility: 'all',
    teams: [
        { id: 'a', name: 'Alpha', color: '#00f', members: ['one'] },
        { id: 'b', name: 'Bravo', color: '#f00', members: ['two'] },
    ],
} as TeamSettings;

const membersAfter = (assignments: Array<[string, string]>) => (
    assignTeamMembers(settings, new Map(assignments)).teams.map(({ members }) => members)
);

describe('assignTeamMembers', () => {
    it('keeps every viewer of a group that joins at once', () => {
        expect(membersAfter([['three', 'a'], ['four', 'b'], ['five', 'a']])).toEqual([['one', 'three', 'five'], ['two', 'four']]);
    });

    it('moves a viewer from one team to another', () => {
        expect(membersAfter([['one', 'b']])).toEqual([[], ['two', 'one']]);
    });

    it('takes a viewer out of all teams', () => {
        expect(membersAfter([['one', '']])).toEqual([[], ['two']]);
    });
});
