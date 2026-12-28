package local.nexus.mobile;

import android.app.Activity;
import android.content.Intent;
import android.hardware.biometrics.*;
import android.net.Uri;
import android.os.*;
import android.security.keystore.*;
import android.speech.*;
import android.util.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import java.util.concurrent.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

public final class Main extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final String ALIAS = "nexus-unlock-v1";
    private static final int STRONG = BiometricManager.Authenticators.BIOMETRIC_STRONG;
    private final Map<String,String> replies = new ConcurrentHashMap<>();
    private final ExecutorService disk = Executors.newSingleThreadExecutor();
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private String exportId, exportBytes;
    private CancellationSignal pending;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        web = new WebView(this);
        web.setOnApplyWindowInsetsListener((v, w) -> {
            android.graphics.Insets in = w.getInsets(WindowInsets.Type.systemBars() |
                WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(in.left, in.top, in.right, in.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
                return !req.getUrl().toString().equals(ORIGIN+"index.html");
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req) {
                Uri u = req.getUrl();
                String path = u.getPath();
                if (u.toString().startsWith(ORIGIN) && path!=null && !path.contains("..")) {
                    String ext = path.substring(path.lastIndexOf('.')+1);
                    String mime = ext.equals("js") ? "application/javascript" : ext.equals("wasm") ?
                        "application/wasm" : MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                    try {
                        return new WebResourceResponse(mime, "UTF-8", 200, "OK", Collections.singletonMap(
                            "Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "+
                            "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:; "+
                            "worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"),
                            getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams p) {
                if(chooser!=null) chooser.onReceiveValue(null);
                chooser=cb;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),1);
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"NexusAndroid");
        web.loadUrl(ORIGIN+"index.html");
    }

    @Override protected void onActivityResult(int code,int status,Intent data) {
        super.onActivityResult(code,status,data);
        Uri uri=status==RESULT_OK && data!=null ? data.getData() : null;
        if(uri!=null && !"content".equals(uri.getScheme())) uri=null;
        final Uri dest=uri;
        if(code==1 && chooser!=null) {
            chooser.onReceiveValue(uri==null ? null : new Uri[]{uri});
            chooser=null;
        } else if(code==2 && exportId!=null) {
            String id=exportId, raw=exportBytes;
            exportId=exportBytes=null;
            if(dest==null) { done(id,false); return; }
            disk.execute(()->{
                try {
                    try(OutputStream stream=getContentResolver().openOutputStream(dest,"wt")) {
                        stream.write(Base64.decode(raw,Base64.NO_WRAP));
                    }
                    done(id,true);
                } catch(Exception e) { fail(id,"Could not export the file."); }
            });
        }
    }
    private static final int AUDIO_REQUEST = 73;
    private Dictation speech;
    private boolean foreground;

    @Override protected void onStart() {
        super.onStart();
        foreground=true;
    }
    @Override protected void onStop() {
        foreground=false;
        if(speech!=null) speech.close("",null);
        super.onStop();
    }
    private boolean speechAvailable() {
        try {
            return Build.VERSION.SDK_INT>=31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(this);
        } catch(RuntimeException unavailable) { return false; }
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants) {
        super.onRequestPermissionsResult(code,permissions,grants);
        if(code!=AUDIO_REQUEST || speech==null || speech.engine!=null) return;
        if(foreground && grants.length>0 && grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)
            speech.start();
        else speech.close(null,"Allow microphone access in Android settings or type a command.");
    }
    private void startSpeech(String id,String token,String lang) {
        if(!foreground || speech!=null || !speechAvailable() || !lang.matches("en-[A-Za-z]{2}")) {
            fail(id,"On-device speech is unavailable. Type a command.");
            return;
        }
        speech=new Dictation(id,token,lang);
        if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)==android.content.pm.PackageManager.PERMISSION_GRANTED)
            speech.start();
        else try {
            requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},AUDIO_REQUEST);
        } catch(RuntimeException e) {
            speech.close(null,"Could not request microphone permission.");
        }
    }
    private final class Dictation implements RecognitionListener {
        final String id,token,lang;
        SpeechRecognizer engine;
        final Runnable timeout=()->close(null,"Dictation timed out. Try again.");
        Dictation(String id,String token,String lang) {
            this.id=id;
            this.token=token;
            this.lang=lang;
        }
        void start() {
            try {
                engine=SpeechRecognizer.createOnDeviceSpeechRecognizer(Main.this);
                engine.setRecognitionListener(this);
                web.postDelayed(timeout,45000);
                engine.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE,lang)
                    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
                    .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1));
            } catch(RuntimeException e) { close(null,"Could not start offline dictation."); }
        }
        void finish() {
            if(engine==null) { close("",null); return; }
            try { engine.stopListening(); }
            catch(RuntimeException e) { close(null,"Could not finish dictation."); }
        }
        void close(String text,String error) {
            if(speech!=this) return;
            speech=null;
            web.removeCallbacks(timeout);
            if(engine!=null) {
                try { engine.destroy(); } catch(RuntimeException ignored) {}
            }
            if(error==null) done(id,text);
            else fail(id,error);
        }
        public void onResults(Bundle result) {
            List<String> words=result.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            close(words==null || words.isEmpty()?"":words.get(0),null);
        }
        public void onError(int code) {
            close(null,code==SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE || code==SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED
                ?"Check Android’s offline English speech settings or type a command."
                :"Could not transcribe. Try again or type a command.");
        }
        public void onBeginningOfSpeech() {}
        public void onBufferReceived(byte[] data) {}
        public void onEndOfSpeech() {}
        public void onEvent(int type,Bundle data) {}
        public void onPartialResults(Bundle data) {}
        public void onReadyForSpeech(Bundle data) {}
        public void onRmsChanged(float db) {}
    }
    @Override protected void onDestroy() {
        if(speech!=null) speech.close("",null);
        if(pending!=null) pending.cancel();
        web.removeJavascriptInterface("NexusAndroid");
        web.destroy();
        disk.shutdown();
        super.onDestroy();
    }
    private void done(String id,Object value) {
        try { replies.put(id,new JSONObject().put("value",value==null?JSONObject.NULL:value).toString()); }
        catch(JSONException e) { fail(id,"Cannot read Android response."); }
    }
    private void fail(String id,String error) {
        replies.put(id,"{\"error\":"+JSONObject.quote(error)+"}");
    }
    public final class Bridge {
        @JavascriptInterface public String result(String id) { return replies.remove(id); }
        @JavascriptInterface public void call(String id,String method,String args) {
            disk.execute(()->{
                try { handle(id,method,new JSONObject(args)); }
                catch(Exception e) { fail(id,"Android could not complete this action. Check storage and try again."); }
            });
        }
    }
    private AtomicFile file(String name) { return new AtomicFile(new File(getFilesDir(),name)); }
    private String read(String name) throws IOException {
        return new String(file(name).readFully(),StandardCharsets.UTF_8);
    }
    private void write(String name,String text) throws IOException {
        AtomicFile f=file(name);
        FileOutputStream stream=f.startWrite();
        try {
            stream.write(text.getBytes(StandardCharsets.UTF_8));
            f.finishWrite(stream);
        } catch(IOException e) { f.failWrite(stream); throw e; }
    }
    private void handle(String id,String method,JSONObject a) throws Exception {
        switch(method) {
            case "speech_status":
                runOnUiThread(()->done(id,speechAvailable())); break;
            case "speech_start": {
                String token=a.getString("token"), lang=a.getString("lang");
                runOnUiThread(()->startSpeech(id,token,lang)); break;
            }
            case "speech_finish": case "speech_cancel": {
                String token=a.getString("token");
                runOnUiThread(()->{
                    if(speech!=null && token.equals(speech.token)) {
                        if(method.equals("speech_finish")) speech.finish();
                        else speech.close("",null);
                    }
                    done(id,null);
                });
                break;
            }
            case "profile":
                done(id,file("profile").getBaseFile().exists()?read("profile"):null); break;
            case "create_profile":
                if(file("profile").getBaseFile().exists()) throw new IOException();
                write("vault","1\n"+a.getString("archive"));
                write("profile",a.getString("header"));
                done(id,null); break;
            case "load_profile": {
                String text=read("vault");
                int index=text.indexOf('\n');
                done(id,new JSONArray().put(Long.parseLong(text.substring(0,index))).put(text.substring(index+1))); break;
            }
            case "save_profile": {
                long generation=a.getLong("generation");
                if(!read("vault").startsWith(generation+"\n")) throw new IOException();
                write("vault",(generation+1)+"\n"+a.getString("archive"));
                done(id,null); break;
            }
            case "rewrap_profile":
                if(!read("profile").equals(a.getString("expected"))) throw new IOException();
                disable();
                write("profile",a.getString("header")); done(id,null); break;
            case "backup_folder": done(id,"private app storage. Export a copy before uninstalling."); break;
            case "snapshot": {
                String reason=a.getString("reason");
                if(!reason.matches("daily|weekly|update|manual|restore")) throw new IOException();
                String prefix="NEXUS-"+reason+"-";
                String name=prefix+System.currentTimeMillis()+".nexus";
                write(name,a.getString("data"));
                if(reason.matches("daily|weekly")) {
                    String[] files=getFilesDir().list((dir,n)->n.startsWith(prefix)&&n.endsWith(".nexus"));
                    if(files!=null) {
                        Arrays.sort(files);
                        for(int i=0;i<files.length-14;i++) file(files[i]).delete();
                    }
                }
                done(id,name); break;
            }
            case "snapshots": {
                String[] files=getFilesDir().list((dir,n)->n.endsWith(".nexus"));
                Arrays.sort(files,Collections.reverseOrder());
                done(id,new JSONArray(Arrays.asList(files))); break;
            }
            case "snapshot_read": {
                String name=a.getString("name");
                if(!name.matches("NEXUS-[a-z]+-[0-9]+[.]nexus")) throw new IOException();
                done(id,read(name)); break;
            }
            case "export_file": {
                String name=new File(a.getString("name")).getName(), raw=a.getString("data");
                runOnUiThread(()->{
                    if(exportId!=null) { fail(id,"Another export is open."); return; }
                    exportId=id; exportBytes=raw;
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream")
                        .putExtra(Intent.EXTRA_TITLE,name),2);
                }); break;
            }
            case "bio_status": done(id,file("biometric").getBaseFile().exists()); break;
            case "bio_disable": disable(); done(id,null); break;
            case "bio_enable": case "bio_open":
                String payload=a.optString("payload",null);
                runOnUiThread(()->biometric(id,payload)); break;
            default: fail(id,"Unavailable on Android.");
        }
    }
    private KeyStore keys() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        return ks;
    }
    private void disable() throws Exception {
        file("biometric").delete();
        keys().deleteEntry(ALIAS);
    }
    private void biometric(String id,String payload) {
        if(pending!=null) { fail(id,"Another prompt is active."); return; }
        if(getSystemService(BiometricManager.class).canAuthenticate(STRONG)!=BiometricManager.BIOMETRIC_SUCCESS) {
            fail(id,"Set up a supported fingerprint or strong biometric in Android settings first.");
            return;
        }
        try {
            final boolean enroll=payload!=null;
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            final byte[] input;
            if(enroll) {
                disable();
                KeyGenerator generator=KeyGenerator.getInstance("AES","AndroidKeyStore");
                generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256).setUserAuthenticationRequired(true)
                    .setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG)
                    .setInvalidatedByBiometricEnrollment(true).build());
                cipher.init(Cipher.ENCRYPT_MODE,generator.generateKey());
                input=payload.getBytes(StandardCharsets.UTF_8);
            } else {
                byte[] blob=file("biometric").readFully();
                cipher.init(Cipher.DECRYPT_MODE,keys().getKey(ALIAS,null),new GCMParameterSpec(128,blob,0,12));
                input=Arrays.copyOfRange(blob,12,blob.length);
            }
            final CancellationSignal signal=new CancellationSignal();
            pending=signal;
            BiometricPrompt prompt=new BiometricPrompt.Builder(this)
                .setTitle(enroll?"Enable NEXUS biometric unlock":"Unlock NEXUS")
                .setAllowedAuthenticators(STRONG)
                .setNegativeButton("Cancel",getMainExecutor(),(d,i)->{
                    pending=null; fail(id,"Biometric unlock canceled.");
                }).build();
            prompt.authenticate(new BiometricPrompt.CryptoObject(cipher),signal,getMainExecutor(),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationError(int code,CharSequence detail) {
                        pending=null; fail(id,detail.toString());
                    }
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        pending=null;
                        try {
                            Cipher authorized=result.getCryptoObject().getCipher();
                            byte[] output=authorized.doFinal(input);
                            if(enroll) {
                                AtomicFile f=file("biometric");
                                FileOutputStream stream=f.startWrite();
                                try {
                                    stream.write(authorized.getIV());
                                    stream.write(output);
                                    f.finishWrite(stream);
                                } catch(IOException e) { f.failWrite(stream); throw e; }
                                done(id,true);
                            } else {
                                done(id,new String(output,StandardCharsets.UTF_8));
                                Arrays.fill(output,(byte)0);
                            }
                        } catch(Exception e) { fail(id,"Use your password and enable biometric unlock again."); }
                        finally { Arrays.fill(input,(byte)0); }
                    }
                });
        } catch(Exception e) {
            pending=null;
            fail(id,"Biometric key unavailable. Unlock with your password and set up biometrics again.");
        }
    }
}
