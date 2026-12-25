import type { TeamSettings } from '../types';

/** Moves each viewer to the given team and out of the others. An empty team id is no team. */
export function assignTeamMembers(settings: TeamSettings, teamByViewer: Map<string, string>): TeamSettings {
    return {
        ...settings,
        teams: settings.teams.map((team) => ({
            ...team,
            members: [
                ...team.members.filter((viewerId) => !teamByViewer.has(viewerId)),
                ...[...teamByViewer].filter(([, teamId]) => teamId === team.id).map(([viewerId]) => viewerId),
            ],
        })),
    };
}
