import {ensureBinary, checkForUpdate, clearCache} from 'cloakbrowser'


(async ()=>{
    console.log('Initializing CloakBrowser binary...');
    await ensureBinary();
    console.log('CloakBrowser binary initialization complete.');
    await checkForUpdate();
    console.log('CloakBrowser update check complete.');
    await clearCache();
    console.log('CloakBrowser cache cleared.');
})();