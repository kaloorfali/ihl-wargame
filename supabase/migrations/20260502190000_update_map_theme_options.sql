ALTER TABLE user_preferences
DROP CONSTRAINT IF EXISTS user_preferences_map_theme_check;

UPDATE user_preferences
SET map_theme = 'DARK'
WHERE map_theme = 'BLANK';

ALTER TABLE user_preferences
ADD CONSTRAINT user_preferences_map_theme_check
CHECK (map_theme IN (
    'DARK',
    'LIGHT',
    'OSM',
    'GRAY',
    'OPEN_TOPO',
    'SATELLITE',
    'TERRAIN',
    'POSITRON',
    'BRIGHT',
    'LIBERTY',
    'LIBERTY_3D'
));
