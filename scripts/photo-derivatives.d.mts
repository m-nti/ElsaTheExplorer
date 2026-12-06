/**
 * The id fold is data both emitters must agree on (#114). The test imports the
 * generator's own function rather than restating the pipeline, so a change here
 * cannot silently drift from `photos.php`.
 */
export function slugify(value: string): string;
