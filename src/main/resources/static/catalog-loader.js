(async () => {
    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.onload = resolve;
            script.onerror = reject;
            script.src = src;
            document.head.append(script);
        });
    }

    try {
        const response = await fetch("/catalog/bank");
        if (!response.ok) throw new Error("Catalog unavailable");

        window.bankCatalog = await response.json();
        await loadScript("i18n.js");
        await loadScript("app.js");
    } catch {
        document.getElementById("app").textContent =
            "Не удалось загрузить ORDA Bank. Обновите страницу.";
    }
})();