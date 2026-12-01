<script lang="ts">
	import { onMount } from 'svelte';
	import { base } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import ShareBar from '$lib/components/ShareBar.svelte';
	import { SITE } from '$lib/config/site';
	import { SOURCES } from '$lib/config/sources';
	import manifest from '../../../static/data/manifest.json';

	const day = (iso: string) =>
		new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
	/** Every date a dataset was retrieved on, read from the same file as the Sources page. */
	const retrieved = SOURCES.flatMap((s) => s.retrieved.match(/\d{4}-\d{2}-\d{2}/g) ?? []).sort();
	const built = (manifest as { built: string }).built;

	let home = $state('');
	onMount(() => (home = `${location.origin}${base}/`));

	const LINK = 'underline decoration-line underline-offset-4 hover:text-accent';
</script>

<Seo
	title="About"
	description="What Platbook is for, the rules it follows, how current its data is, and how to cite it."
/>

<div class="h-full overflow-y-auto">
	<article class="mx-auto max-w-3xl px-4 py-10 sm:py-14">
		<h1 class="text-2xl font-semibold sm:text-3xl">About {SITE.name}</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			{SITE.name} is a map of where the United States agricultural system operates. It was built for undergraduate
			teaching, to show where food, feed, fiber, and fuel are grown, processed, moved, and sold, using
			records that anyone can check.
		</p>

		<section class="mt-10" aria-labelledby="name">
			<h2 id="name" class="scroll-mt-6 text-xl font-semibold">The name</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				A plat book is a bound set of county maps that shows rural land parcel by parcel. The site
				takes its name from them.
			</p>
		</section>

		<section class="mt-10" aria-labelledby="rules">
			<h2 id="rules" class="scroll-mt-6 text-xl font-semibold">Rules the site follows</h2>
			<ul class="mt-3 max-w-2xl list-disc space-y-2 pl-5 leading-relaxed">
				<li>
					Every figure comes from a public record named on the
					<a class={LINK} href="{base}/sources/">Sources</a> page. Statements with no source are left
					out.
				</li>
				<li>
					Individual farms appear only where a state or the farm itself has published the record.
					Farm figures from the census are shown by county.
				</li>
				<li>
					The site leaves out the names of people, phone numbers, and mailing addresses found in the
					source files.
				</li>
				<li>The text states what the records show and leaves conclusions to the reader.</li>
			</ul>
		</section>

		<section class="mt-10" aria-labelledby="current">
			<h2 id="current" class="scroll-mt-6 text-xl font-semibold">How current it is</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The map draws on {SOURCES.length} public datasets, retrieved between {day(retrieved[0])} and
				{day(retrieved[retrieved.length - 1])}. Its data files were last rebuilt on {day(built)}.
				Nothing on the map updates by itself. Each dataset describes the dates given in its entry on
				the Sources page, and some of those dates are several years old.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				This is an early version, and layers are still being added. The <a
					class={LINK}
					href="{base}/learn/limits/">Limits of the data</a
				> page lists what the records cannot show and which stages are still empty.
			</p>
		</section>

		<section class="mt-10" aria-labelledby="outside">
			<h2 id="outside" class="scroll-mt-6 text-xl font-semibold">
				What the site loads from elsewhere
			</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The background map is loaded from OpenFreeMap, and aerial photographs are loaded from a U.S.
				Geological Survey service when the map is zoomed in close. A browser that loads them sends
				its internet address to those services, as it does to any website it visits.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				Everything else comes from this site's own files, including the data and the typeface. The
				site sets no cookies, keeps nothing in the browser, and runs no visitor tracking.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				Text is set in Public Sans, an open typeface from the U.S. Web Design System, used under the
				SIL Open Font License.
			</p>
		</section>

		<section class="mt-10" aria-labelledby="cite">
			<h2 id="cite" class="scroll-mt-6 text-xl font-semibold">Citing the map</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				Every panel on the map and every county profile has a button that copies a citation for that
				view, with its sources and the date. A citation should also name the original dataset, and
				each panel links to it. The buttons below copy a citation for the site as a whole.
			</p>
			<div class="mt-4 flex max-w-sm gap-2">
				<ShareBar title={SITE.subject} link={home} />
			</div>
		</section>

		<section class="mt-10" aria-labelledby="reuse">
			<h2 id="reuse" class="scroll-mt-6 text-xl font-semibold">Reusing the map</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The code is under the MIT License. Text and data files made for this site are under Creative
				Commons Attribution 4.0, which allows copying and adapting with credit. Each source dataset
				keeps its own terms, and the <a class={LINK} href="{base}/sources/">Sources</a> page lists them.
			</p>
		</section>

		<section class="mt-10" aria-labelledby="contact">
			<h2 id="contact" class="scroll-mt-6 text-xl font-semibold">Corrections and contact</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The records behind the map contain errors, and readers who know a place often spot them
				first. Corrections and suggestions go to the <a class={LINK} href="{base}/feedback/"
					>Feedback</a
				> page. Every panel also has a correction link that carries the record on screen.
			</p>
			{#if SITE.repo}
				<p class="mt-3 max-w-2xl leading-relaxed">
					The code and the data pipeline are kept on GitHub at
					<a class={LINK} href="https://github.com/{SITE.repo}">{SITE.repo}</a>.
				</p>
			{/if}
		</section>
	</article>
</div>
