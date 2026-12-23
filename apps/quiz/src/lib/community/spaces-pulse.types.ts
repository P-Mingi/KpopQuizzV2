// CM-SP01: what cm_spaces_pulse gives the Spaces hub. Counts only for spaces; names only for accepted friends and Team.
export interface SpacePulse { space_id: number; unread: number; mention: boolean; active: number | null }
export interface CirclePerson { user_id: string; name: string; avatar_url: string | null; team: boolean }
export interface PulseResult { spaces: SpacePulse[]; circle: CirclePerson[] }
