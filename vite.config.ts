import vinext from 'vinext';
import {defineConfig} from 'vite';
export default defineConfig({
 plugins:[vinext()],
 server:{fs:{deny:['.env*','**/.env*','**/.secrets/**','**/.local-data/**','**/server/**','**/scripts/**']},host:'127.0.0.1',port:5173,strictPort:true,watch:{usePolling:true},proxy:{'/api':{target:'http://127.0.0.1:4311',changeOrigin:false,timeout:360000,proxyTimeout:360000}}},
 preview:{host:'127.0.0.1',port:5173,proxy:{'/api':{target:'http://127.0.0.1:4311',changeOrigin:false}}}
});
