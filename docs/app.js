import '@material/web/button/filled-button.js';
import '@material/web/textfield/outlined-text-field.js';

const $ = id => document.getElementById(id);
const block = (type, message0, args0) =>
  ({type, message0, args0, previousStatement: null, nextStatement: null, colour: 265});
const field = (name, text) => ({type: 'field_input', name, text});

Blockly.defineBlocksWithJsonArray([
  block('m_text', 'Text %1', [field('A', 'Hello!')]),
  block('m_button', 'Button %1 shows message %2', [field('A', 'Tap me'), field('B', 'Hi')]),
  block('m_input', 'Input box %1', [field('A', 'Your name')])
]);
const ws = Blockly.inject('blocks', {renderer: 'zelos', toolbox: {kind: 'flyoutToolbox',
  contents: ['m_text', 'm_button', 'm_input'].map(type => ({kind: 'block', type}))}});

const str = s => JSON.stringify(s).replace(/\$/g, '\\$'); // safe Kotlin string

function update() {
  const color = $('color').value;
  const phone = $('phone');
  phone.replaceChildren();
  phone.style.setProperty('--md-sys-color-primary', color);
  let ui = '';
  for (const top of ws.getTopBlocks(true)) {
    for (let b = top; b; b = b.getNextBlock()) {
      const a = b.getFieldValue('A');
      let el;
      if (b.type === 'm_text') {
        el = document.createElement('div'); el.textContent = a;
        ui += `Text(${str(a)})\n`;
      } else if (b.type === 'm_button') {
        el = document.createElement('md-filled-button'); el.textContent = a;
        ui += `Button(onClick = { Toast.makeText(context, ${str(b.getFieldValue('B'))}, Toast.LENGTH_SHORT).show() }) { Text(${str(a)}) }\n`;
      } else {
        el = document.createElement('md-outlined-text-field'); el.label = a;
        ui += `run {\n var v by remember { mutableStateOf("") }\n OutlinedTextField(v, { v = it }, label = { Text(${str(a)}) })\n}\n`;
      }
      phone.append(el);
    }
  }
  if ($('manual').checked) return;
  const argb = `Color(0xFF${color.slice(1)})`;
  $('code').value = `package com.example.app

import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            val context = LocalContext.current
            val dark = isSystemInDarkTheme()
            val colors = if (${$('dynamic').checked} && Build.VERSION.SDK_INT >= 31) {
                if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
            } else {
                if (dark) darkColorScheme(primary = ${argb}) else lightColorScheme(primary = ${argb})
            }
            MaterialTheme(colorScheme = colors) {
                Surface(Modifier.fillMaxSize()) {
                    Column(Modifier.safeDrawingPadding().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)) {
${ui}
                    }
                }
            }
        }
    }
}
`;
}
ws.addChangeListener(update);
$('color').oninput = $('dynamic').onchange = update;
$('manual').onchange = () => { $('code').readOnly = !$('manual').checked; update(); };
update();

$('build').onclick = async () => {
  const repo = $('repo').value.trim();
  const api = `https://api.github.com/repos/${repo}`;
  const headers = {Authorization: `Bearer ${$('token').value.trim()}`};
  const url = `${api}/contents/app/src/main/java/com/example/app/MainActivity.kt`;
  const say = t => $('status').textContent = t;

  say('Uploading...');
  const old = await fetch(url, {headers, cache: 'no-store'});
  const sha = old.ok ? (await old.json()).sha : undefined;
  const text = $('code').value + `\n// build ${Date.now()}\n`;
  const content = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
  const res = await fetch(url, {method: 'PUT', headers,
    body: JSON.stringify({message: 'Build app', content, sha})});
  if (!res.ok) return say(`Upload failed (${res.status}). Check repo name and token.`);
  const commit = (await res.json()).commit.sha;

  for (let i = 0; i < 60; i++) {
    say(`Compiling... ${i * 15}s`);
    await new Promise(r => setTimeout(r, 15000));
    const rel = await fetch(`${api}/releases/tags/build-${commit}`, {headers, cache: 'no-store'});
    if (rel.ok) {
      const a = document.createElement('a');
      a.href = (await rel.json()).assets[0]?.browser_download_url;
      a.textContent = 'Download APK';
      return $('status').replaceChildren(a);
    }
  }
  say('Error :(');
};
