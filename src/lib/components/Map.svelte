<script lang="ts">
	import { onMount } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	// Vite bundles the worker as its own chunk; MapLibre 6 otherwise looks for a sibling file that
	// does not exist once Vite has pre-bundled the library.
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import { Protocol } from 'pmtiles';

	maplibregl.setWorkerUrl(workerUrl);

	/** OpenFreeMap: free vector tiles, no key, no usage limits. */
	const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';

	let container: HTMLDivElement;
	let map: maplibregl.Map | undefined;

	let { onready }: { onready?: (m: maplibregl.Map) => void } = $props();

	onMount(() => {
		// Register the pmtiles:// protocol once so facility layers can be served as single files.
		const protocol = new Protocol();
		maplibregl.addProtocol('pmtiles', protocol.tile);

		map = new maplibregl.Map({
			container,
			style: STYLE_URL,
			center: [-96.5, 39.5],
			zoom: 3.6,
			// low enough to follow a line from a port to a country on the far side of an ocean
			minZoom: 1.3,
			maxZoom: 18,
			attributionControl: { compact: true },
			hash: true
		});
		map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'bottom-right');
		map.addControl(new maplibregl.ScaleControl({ unit: 'imperial', maxWidth: 72 }), 'bottom-right');
		map.on('load', () => {
			onready?.(map!);
		});

		return () => {
			map?.remove();
			maplibregl.removeProtocol('pmtiles');
		};
	});
</script>

<!-- Outer wrapper owns positioning; MapLibre's stylesheet forces its own container to position: relative. -->
<div class="absolute inset-0">
	<div bind:this={container} class="h-full w-full"></div>
</div>
