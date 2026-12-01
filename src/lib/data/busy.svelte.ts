/**
 * How many data files are on their way. The mark in the header turns while this is above zero, so
 * every load on the site has one quiet sign that something is arriving.
 */
export const busy = $state({ n: 0 });
