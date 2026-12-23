from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    page = browser.new_page()
    page.set_default_timeout(10000)
    page.on("pageerror", lambda error: print("UI error", error))
    page.goto("http://127.0.0.1:8000")
    page.set_input_files("#fileInput", {"name": "lesson.txt", "mimeType": "text/plain",
                         "buffer": b"The Meridian engine stores cobalt energy. Indigo turbines regulate the thermal cycle."})
    page.click("#ingestBtn")
    page.locator("#docList").get_by_text("Ingested", exact=True).wait_for()
    page.reload()
    page.locator("#docList").get_by_text("Ingested", exact=True).wait_for()
    page.fill("#countInput", "1")
    for mode, output in [("notes","notesContent"), ("flashcards","flashcardGrid"),
                         ("questions","questionsList"), ("quiz","quizQuestion")]:
        page.click(f'[data-view="{mode}"]')
        page.click("#generateBtn")
        assert "lesson.txt" in page.inner_text("#"+output)
    page.click("#quizOption-0")
    page.click("#quizNextBtn")
    page.wait_for_selector("#quizResultCard")
    page.click('[data-view="chat"]')
    page.fill("#chatInput", "What is the Meridian engine?")
    page.click("#chatSendBtn")
    page.locator("#chatMessages").get_by_text("cobalt energy", exact=False).wait_for()
    page.click('[aria-label="Remove lesson.txt"]')
    page.wait_for_selector("#emptyDocs")
    browser.close()
