import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { DeployConfig } from './types';

export function activate(context: vscode.ExtensionContext) {
  // Register command to open synerthink.bot.json specifically
  const openSynerthinkDisposable = vscode.commands.registerCommand('deploybot.openDotBotDotJson', async () => {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (workspaceFolder) {
      const synerthinkPath = path.join(workspaceFolder.uri.fsPath, 'synerthink.bot.json');
      if (fs.existsSync(synerthinkPath)) {
        // Use vscode.commands.executeCommand to open with custom editor
          await vscode.commands.executeCommand('vscode.openWith', 
          vscode.Uri.file(synerthinkPath), 
          'deploybot.editor'
        );
      } else {
        vscode.window.showErrorMessage('synerthink.bot.json not found in workspace');
      }
    } else {
      // No workspace folder, let user select a .bot.json file
      const fileUri = await vscode.window.showOpenDialog({
        canSelectFiles: true,
        canSelectFolders: false,
        canSelectMany: false,
        filters: {
          'Bot JSON files': ['bot.json'],
          'All files': ['*']
        },
        openLabel: 'Open Bot JSON File'
      });
      
      if (fileUri && fileUri[0]) {
        await vscode.commands.executeCommand('vscode.openWith', 
          fileUri[0], 
          'deploybot.editor'
        );
      }
    }
  });

  // Register custom editor for .bot.json files
  const customEditorProvider = new DeployBotEditorProvider(context);
  const customEditorDisposable = vscode.window.registerCustomEditorProvider(
    'deploybot.editor',
    customEditorProvider,
    {
      webviewOptions: {
        retainContextWhenHidden: true
      },
      supportsMultipleEditorsPerDocument: false
    }
  );

  context.subscriptions.push(openSynerthinkDisposable, customEditorDisposable);
}

class DeployBotEditorProvider implements vscode.CustomTextEditorProvider {
  private currentWebviewPanel: vscode.WebviewPanel | undefined;
  
  constructor(private readonly context: vscode.ExtensionContext) {}

  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    try {
      this.currentWebviewPanel = webviewPanel;
      
      webviewPanel.webview.options = {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'out', 'webview')]
      };

      const journalData = this.getDocumentAsJson(document);
      const fileName = path.basename(document.uri.fsPath);
      
      // Set appropriate title based on file name
  webviewPanel.title = `DeployBot - ${fileName}`;
      
  const htmlContent = this.getEditorHtml(webviewPanel.webview, journalData, fileName);
      console.log('Setting webview HTML content...');
      webviewPanel.webview.html = htmlContent;
      
      // Show success message
  vscode.window.showInformationMessage(`DeployBot: Loaded ${fileName} with ${journalData?.entries?.length || 0} entries`);

      const updateWebview = () => {
        const data = this.getDocumentAsJson(document);
        webviewPanel.webview.postMessage({
          command: 'journalLoaded',
          journal: data,
          fileName: fileName
        });
      };

      const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument(e => {
        if (e.document.uri.toString() === document.uri.toString()) {
          updateWebview();
        }
      });

      webviewPanel.onDidDispose(() => {
        this.currentWebviewPanel = undefined;
        changeDocumentSubscription.dispose();
      });

      webviewPanel.webview.onDidReceiveMessage(msg => {
        switch (msg.command) {
          case 'saveJournal':
            if (msg.journal) {
              this.updateTextDocument(document, msg.journal);
              vscode.window.showInformationMessage('Journal saved');
            }
            break;
          case 'validateJson':
            this.validateJsonStructure(document);
            break;
          case 'exportSummary':
            this.exportSummary(this.getDocumentAsJson(document), fileName);
            break;
          case 'runCommand':
            this.runEntryCommand(msg.entry, msg.entryIndex);
            break;
        }
      });
    } catch (err) {
  vscode.window.showErrorMessage(`Failed to load DeployBot: ${err}`);
    }
  }

  private getEditorHtml(_webview: vscode.Webview, journalData: any, fileName: string): string {
  const nonce = this.getNonce();
  const webview = _webview;
  const baseOut = vscode.Uri.joinPath(this.context.extensionUri, 'out', 'webview');
  const cssUri = webview.asWebviewUri(vscode.Uri.joinPath(baseOut, 'journal.css'));
  const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(baseOut, 'webview-bundle.js'));
  const htmlTemplatePath = path.join(this.context.extensionUri.fsPath, 'src', 'webview', 'journal.html');
  const htmlTemplate = fs.readFileSync(htmlTemplatePath, 'utf8');
  const safeJson = JSON.stringify(journalData || {});

  // Build CSP allowing webview resources and scripts with nonce
  const cspSource = webview.cspSource;
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource}; script-src 'nonce-${nonce}' ${cspSource};" />`;

  // Prepare replacements
  let html = htmlTemplate;
  // replace CSP meta tag
  html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, cspMeta);
  // inject file-specific values
  html = html.replace(/__FILENAME__/g, this.escapeHtml(fileName));
  html = html.replace(/__ENTRY_COUNT__/g, String(journalData?.entries?.length || 0));
  html = html.replace(/__PROJECT__/g, this.escapeHtml(journalData?.metadata?.project || 'Unknown'));
  html = html.replace(/__ENV__/g, this.escapeHtml(journalData?.metadata?.environment || 'Unknown'));
  html = html.replace(/__JOURNAL_JSON__/g, safeJson);
  // inject CSS link and bundled script by matching the placeholder-containing tags first
  // this uses a flexible regex so it works regardless of the nonce placeholder replacement order
  const cssLink = `<link rel="stylesheet" href="${cssUri}">`;
  const scriptTag = `<script nonce="${nonce}" src="${scriptUri}"></script>`;
  html = html.replace(/<style[^>]*>__INLINE_CSS__<\/style>/, cssLink);
  html = html.replace(/<script[^>]*>__INLINE_SCRIPT__<\/script>/, scriptTag);
  // replace remaining nonce placeholders (e.g. the data bootstrap script) after tag injection
  html = html.replace(/__NONCE__/g, nonce);
  // If the scriptTag wasn't injected because the placeholder was removed, append the bundle before </body>
  if (!html.includes(scriptTag)) {
    html = html.replace(/<\/body>/i, `${scriptTag}</body>`);
  }
  // If the CSS link wasn't injected (no placeholder present), insert it into the <head>
  if (!html.includes(cssLink)) {
    // Prefer inserting right before </head>
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${cssLink}</head>`);
    } else {
      // fallback: prepend to document
      html = cssLink + html;
    }
  }
  return html;
  }

  private escapeHtml(s: string): string {
    return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
  }

  private getNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
      text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
  }

  private runEntryCommand(entry: any, entryIndex: number): void {
    const command = entry.command?.trim();
    if (!command) {
      vscode.window.showWarningMessage('No command specified for this entry');
      return;
    }

    // Show progress notification
    vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
  title: `Running: ${entry.title || `Entry ${entryIndex + 1}`}`,
      cancellable: true
    }, async (progress, token) => {
      try {
        progress.report({ message: 'Executing command...' });
        
        // Create terminal for execution
        const terminal = vscode.window.createTerminal({
          name: `DeployBot: ${entry.title || `Entry ${entryIndex + 1}`}`,
          cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
        });

        terminal.show();
        
        // Prepare payload as request body data
        let payloadData = '';
        let fullCommand = command;

        if (entry.payload && typeof entry.payload === 'object' && Object.keys(entry.payload).length > 0) {
          try {
            // Treat payload as DeployConfig where possible
            const payload: DeployConfig = entry.payload as DeployConfig;
            // Basic normalization: if env is array, keep it; otherwise allow object
            // Convert payload to JSON string for request body
            payloadData = JSON.stringify(payload);
            
            // Replace common placeholders in the command
            fullCommand = command
              .replace(/\$PAYLOAD/g, `'${payloadData.replace(/'/g, `'"'"'`)}'`)
              .replace(/\${PAYLOAD}/g, `'${payloadData.replace(/'/g, `'"'"'`)}'`)
              .replace(/\$\{payload\}/g, `'${payloadData.replace(/'/g, `'"'"'`)}'`)
              .replace(/\$payload/g, `'${payloadData.replace(/'/g, `'"'"'`)}'`);
            
            // If command contains curl and no -d option, add the payload as -d
            if (fullCommand.includes('curl') && !fullCommand.includes(' -d ') && !fullCommand.includes(' --data')) {
              // Find the position to insert -d option (before URL if present, or at the end)
              const urlMatch = fullCommand.match(/(https?:\/\/[^\s]+)/);
              if (urlMatch) {
                const urlIndex = fullCommand.indexOf(urlMatch[0]);
                fullCommand = fullCommand.slice(0, urlIndex) + 
                             `-d '${payloadData}' -H "Content-Type: application/json" ` + 
                             fullCommand.slice(urlIndex);
              } else {
                fullCommand += ` -d '${payloadData}' -H "Content-Type: application/json"`;
              }
            }
          } catch (error) {
            console.error('Failed to process payload:', error);
            vscode.window.showWarningMessage('Failed to process payload data');
          }
        }
        
        // Execute command with payload integration
        terminal.sendText(fullCommand);
        
        // For simple commands, try to capture output using child_process
        const { exec } = require('child_process');
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
        
        exec(fullCommand, { 
          cwd: workspaceRoot,
          timeout: 30000 // 30 second timeout
        }, (error: any, stdout: any, stderr: any) => {
          // Update entry with results
          const timestamp = new Date().toISOString();
          let result: any = {};
          
          if (error) {
            entry.status = 'failed';
            result = {
              success: false,
              error: error.message,
              stderr: stderr,
              timestamp: timestamp
            };
            if (stdout) result.stdout = stdout;
          } else {
            entry.status = 'success';
            result = {
              success: true,
              stdout: stdout,
              timestamp: timestamp
            };
            if (stderr) result.stderr = stderr;
          }
          
          entry.result = result;
          entry.timestamp = timestamp;
          
          // Update the document
          this.updateEntryInActiveDocument(entryIndex, entry);
          
          // Notify webview of the update
          if (this.currentWebviewPanel) {
            this.currentWebviewPanel.webview.postMessage({
              command: 'entryUpdated',
              entryIndex: entryIndex,
              entry: entry
            });
          }
          
          const message = error 
            ? `Command failed: ${entry.title}` 
            : `Command completed: ${entry.title}`;
          
          if (error) {
            vscode.window.showErrorMessage(message);
          } else {
            vscode.window.showInformationMessage(message);
          }
        });
        
      } catch (err) {
        vscode.window.showErrorMessage(`Failed to execute command: ${err}`);
      }
    });
  }

  private updateEntryInActiveDocument(entryIndex: number, updatedEntry: any): void {
    // Find the active document that matches our journal
    const activeEditor = vscode.window.activeTextEditor;
    if (!activeEditor || !activeEditor.document.fileName.endsWith('.bot.json')) {
      return;
    }
    
    try {
      const document = activeEditor.document;
      const journalData = this.getDocumentAsJson(document);
      
      if (journalData.entries && journalData.entries[entryIndex]) {
        journalData.entries[entryIndex] = updatedEntry;
        this.updateTextDocument(document, journalData);
      }
    } catch (error) {
      console.error('Failed to update document:', error);
    }
  }

  private addNewEntry(document: vscode.TextDocument, entry: any): void {
    const data = this.getDocumentAsJson(document);
    if (!data.entries) {
      data.entries = [];
    }
    
    // Generate a unique ID for the entry
    entry.id = `entry-${String(data.entries.length + 1).padStart(3, '0')}`;
    entry.timestamp = new Date().toISOString();
    
    data.entries.push(entry);
    
    // Update summary
    if (data.summary) {
      data.summary.totalEntries = data.entries.length;
      data.summary.lastDeployment = entry.timestamp;
      
      // Update services list
      if (entry.service && !data.summary.services.includes(entry.service)) {
        data.summary.services.push(entry.service);
      }
    }
    
    this.updateTextDocument(document, data);
    vscode.window.showInformationMessage(`New entry "${entry.title}" added to journal`);
  }

  private deleteEntry(document: vscode.TextDocument, entryId: string): void {
    const data = this.getDocumentAsJson(document);
    if (data.entries) {
      const initialLength = data.entries.length;
      data.entries = data.entries.filter((entry: any) => entry.id !== entryId);
      
      if (data.entries.length < initialLength) {
        // Update summary
        if (data.summary) {
          data.summary.totalEntries = data.entries.length;
        }
        
        this.updateTextDocument(document, data);
        vscode.window.showInformationMessage(`Entry deleted from journal`);
      } else {
        vscode.window.showWarningMessage(`Entry with ID ${entryId} not found`);
      }
    }
  }

  private exportSummary(journalData: any, fileName: string): void {
    if (!journalData || !journalData.entries) {
      vscode.window.showWarningMessage('No data to export');
      return;
    }

    const summary = {
      project: journalData.metadata?.project || 'Unknown',
      environment: journalData.metadata?.environment || 'Unknown',
      totalEntries: journalData.entries.length,
      services: [...new Set(journalData.entries.map((e: any) => e.service).filter(Boolean))],
      statuses: journalData.entries.reduce((acc: any, entry: any) => {
        acc[entry.status] = (acc[entry.status] || 0) + 1;
        return acc;
      }, {}),
      lastUpdated: new Date().toISOString(),
      fileName: fileName
    };

    const summaryText = JSON.stringify(summary, null, 2);
    
    vscode.workspace.openTextDocument({
      content: summaryText,
      language: 'json'
    }).then(doc => {
      vscode.window.showTextDocument(doc);
    });
  }

  private validateJsonStructure(document: vscode.TextDocument): void {
    try {
      const data = this.getDocumentAsJson(document);
      const issues: string[] = [];

      // Check required fields
      if (!data.metadata) {
        issues.push('Missing metadata section');
      } else {
        if (!data.metadata.project) issues.push('Missing metadata.project');
        if (!data.metadata.environment) issues.push('Missing metadata.environment');
        if (!data.metadata.version) issues.push('Missing metadata.version');
      }

      if (!Array.isArray(data.entries)) {
        issues.push('entries should be an array');
      } else {
        data.entries.forEach((entry: any, index: number) => {
          if (!entry.id) issues.push(`Entry ${index}: missing id`);
          if (!entry.title) issues.push(`Entry ${index}: missing title`);
          if (!entry.timestamp) issues.push(`Entry ${index}: missing timestamp`);
          if (!entry.status) issues.push(`Entry ${index}: missing status`);
        });
      }

      if (issues.length === 0) {
        vscode.window.showInformationMessage('✅ JSON structure is valid');
      } else {
        vscode.window.showWarningMessage(`⚠️ Validation issues found:\n${issues.join('\n')}`);
      }
    } catch (error) {
      vscode.window.showErrorMessage(`❌ Invalid JSON: ${error}`);
    }
  }

  private getDocumentAsJson(document: vscode.TextDocument): any {
    const text = document.getText();
    if (text.trim().length === 0) {
      return {
        metadata: {
          version: "1.0",
          createdAt: new Date().toISOString(),
          project: "New Project",
          environment: "dev",
          description: "New DeployBot"
        },
        entries: [],
        summary: {
          totalEntries: 0,
          services: [],
          lastDeployment: null,
          environment: "dev",
          project: "New Project"
        }
      };
    }

    try {
      return JSON.parse(text);
    } catch {
      return {
        metadata: {
          version: "1.0",
          createdAt: new Date().toISOString(),
          project: "New Project",
          environment: "dev",
          description: "New DeployBot"
        },
        entries: [],
        summary: {
          totalEntries: 0,
          services: [],
          lastDeployment: null,
          environment: "dev",
          project: "New Project"
        }
      };
    }
  }

  private updateTextDocument(document: vscode.TextDocument, json: any) {
    const edit = new vscode.WorkspaceEdit();
    edit.replace(
      document.uri,
      new vscode.Range(0, 0, document.lineCount, 0),
      JSON.stringify(json, null, 2)
    );
    return vscode.workspace.applyEdit(edit);
  }
}

export function deactivate() {}


