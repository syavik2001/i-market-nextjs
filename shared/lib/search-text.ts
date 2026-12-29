// Text helpers shared by product search (app/api/products/search) and the seed,
// so stored search fields and search queries are normalized the same way.

// Функция для нормализации текста для поиска
export function normalizeSearchText(text: string): string {
	return text
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, ""); // Убираем диакритические знаки
}

// Функция для транслитерации украинских символов в латиницу (включая g и h)
export function transliterateUkrainian(text: string): string {
	const ukrainianMap: Record<string, string> = {
		а: "a",
		б: "b",
		в: "v",
		г: "h",
		д: "d",
		е: "e",
		є: "ye",
		ж: "zh",
		з: "z",
		и: "y",
		і: "i",
		ї: "yi",
		й: "y",
		к: "k",
		л: "l",
		м: "m",
		н: "n",
		о: "o",
		п: "p",
		р: "r",
		с: "s",
		т: "t",
		у: "u",
		ф: "f",
		х: "kh",
		ц: "ts",
		ч: "ch",
		ш: "sh",
		щ: "shch",
		ь: "",
		ю: "yu",
		я: "ya",
	};

	let result = text.toLowerCase();
	for (const [uk, lat] of Object.entries(ukrainianMap)) {
		result = result.replace(new RegExp(uk, "g"), lat);
	}
	return result;
}

// Обратная транслитерация из латиницы в кириллицу
function latinToUkrainian(text: string): string {
	const multiMap: [string, string][] = [
		["shch", "щ"],
		["zh", "ж"],
		["kh", "х"],
		["ts", "ц"],
		["ch", "ч"],
		["sh", "ш"],
		["yu", "ю"],
		["ya", "я"],
		["ye", "є"],
		["yi", "ї"],
	];

	const singleMap: Record<string, string> = {
		a: "а",
		b: "б",
		v: "в",
		g: "г",
		h: "г",
		d: "д",
		e: "е",
		z: "з",
		y: "и",
		i: "і",
		k: "к",
		l: "л",
		m: "м",
		n: "н",
		o: "о",
		p: "п",
		r: "р",
		s: "с",
		t: "т",
		u: "у",
		f: "ф",
	};

	let result = text.toLowerCase();

	for (const [lat, uk] of multiMap) {
		result = result.replace(new RegExp(lat, "g"), uk);
	}

	let singleResult = "";
	for (let i = 0; i < result.length; i++) {
		const char = result[i];
		singleResult += singleMap[char] || char;
	}

	return singleResult;
}

// Функция для создания вариантов поиска
export function createSearchVariants(query: string): string[] {
	const normalized = normalizeSearchText(query);
	const lower = query.toLowerCase();
	const variants = [query, lower, normalized];

	// 1. Прямая транслитерация укр -> латиница
	const ukVariant = transliterateUkrainian(lower);
	if (ukVariant !== lower) {
		variants.push(ukVariant);
	}

	// 2. Вариант с заменой 'g' <-> 'h' (например, veh <-> veg)
	if (lower.includes("g")) {
		variants.push(lower.replace(/g/g, "h"));
	}
	if (lower.includes("h")) {
		variants.push(lower.replace(/h/g, "g"));
	}

	// 3. Обратная транслитерация латиница -> кириллица (например, veg -> вег)
	const cyrillicVariant = latinToUkrainian(lower);
	if (cyrillicVariant !== lower) {
		variants.push(cyrillicVariant);
	}

	// Убираем дубликаты
	return Array.from(new Set(variants.filter(Boolean)));
}

// Values for Product.searchName / Product.searchNameEn. Computed when products are written
// (see prisma/seed.ts), never during a search request.
export function buildProductSearchFields(name: string, nameEn: string | null) {
	return {
		searchName: `${normalizeSearchText(name)} ${transliterateUkrainian(name)}`.trim(),
		searchNameEn: normalizeSearchText(nameEn ?? name),
	};
}
