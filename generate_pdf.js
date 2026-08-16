const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

(async () => {
    try {
        const browser = await puppeteer.launch({
            executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            headless: 'new'
        });
        const page = await browser.newPage();
        const htmlPath = 'file:///' + path.resolve('firebase_cost_estimate.html').replace(/\\/g, '/');
        
        await page.goto(htmlPath, {waitUntil: 'networkidle0'});
        
        await page.pdf({
            path: 'SurveyVault_Cost_Estimate.pdf',
            format: 'A4',
            printBackground: true,
            margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' }
        });
        
        await browser.close();
        console.log('PDF generated successfully');
    } catch (e) {
        console.error('Error with Chrome, trying Edge...', e.message);
        try {
            const browser = await puppeteer.launch({
                executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
                headless: 'new'
            });
            const page = await browser.newPage();
            const htmlPath = 'file:///' + path.resolve('firebase_cost_estimate.html').replace(/\\/g, '/');
            
            await page.goto(htmlPath, {waitUntil: 'networkidle0'});
            
            await page.pdf({
                path: 'SurveyVault_Cost_Estimate.pdf',
                format: 'A4',
                printBackground: true,
                margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' }
            });
            
            await browser.close();
            console.log('PDF generated successfully with Edge');
        } catch (err) {
            console.error('Failed to generate PDF:', err);
        }
    }
})();
