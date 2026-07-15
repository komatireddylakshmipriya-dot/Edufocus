import React, { Component } from "react";
import EditorComponent from "../Components/Editor/EditorComponent";
import axios from "axios";
import ReconnectingWebSocket from "reconnecting-websocket";
import shareDB from "sharedb/lib/client";
import StringBinding from "../EditorBinding/StringBinding";
import Loader from "../Components/Loader/Loading";
import { notification } from "antd";

const serverURL = process.env.REACT_APP_SERVER_URL || "http://localhost:5000";
const websocketURL = process.env.REACT_APP_WEB_SOCKET_URL || "ws://localhost:5000";

class Editor extends Component {
  constructor(props) {
    super(props);
    this.state = {
      code: "",
      input: "",
      output: "",
      lang: "cpp",
      editor: null,
      monaco: null,
      binding: null,
      videoChat: false,
      runCodeDisabled: false,
      isLoading: true,
    };
  }

  componentDidMount() {
    const id = this.props.match.params.id;
    
    // Create document on backend
    axios
      .post(serverURL, { id })
      .then((res) => {
        console.log("✅ Document initialized:", id);
        
        // Connect to WebSocket for code editing
        const rws = new ReconnectingWebSocket(websocketURL + "/bar");
        const connection = new shareDB.Connection(rws);
        const doc = connection.get("examples", id);

        doc.subscribe((err) => {
          if (err) throw err;
          
          // Get presence for tracking cursors
          const presence = connection.getPresence("examples");
          presence.subscribe((err) => {
            if (err) throw err;
          });
          
          let localPresence = presence.create();

          // Create binding for real-time sync
          let binding = new StringBinding(this, doc, ["content"], localPresence);
          this.setState({ binding, isLoading: false }, () =>
            console.log("✅ Binding established")
          );
          binding.setup(this);

          // Handle remote cursor positions
          presence.on("receive", (id, range) => {
            if (!range) return;
            let isPos =
              range.startLineNumber === range.endLineNumber &&
              range.startColumn === range.endColumn;
            binding.decorations = this.state.editor.deltaDecorations(
              binding.decorations,
              [
                {
                  range: new this.state.monaco.Range(
                    range.startLineNumber,
                    range.startColumn,
                    range.endLineNumber,
                    range.endColumn
                  ),
                  options: {
                    className: isPos ? "cursor-position" : "cursor-selection",
                    glyphMarginClassName: "fa fa-bookmark",
                  },
                },
              ]
            );
            binding.range = range;
          });
        });
      })
      .catch((err) => {
        console.error("❌ Error:", err);
        notification.error({
          message: "Connection Error",
          description: err.toString(),
        });
      });
  }

  editorDidMount = (editor, monaco) => {
    console.log("🎯 Editor mounted");
    editor.focus();
    editor.getModel().pushEOL(0);

    let setup = true;
    editor.onDidChangeCursorSelection((e) => {
      if (setup) {
        let pos = editor.getPosition();
        editor.setSelection(
          new monaco.Range(
            pos.lineNumber,
            pos.column,
            pos.lineNumber,
            pos.column
          )
        );
        setup = false;
        return;
      }
      // Send cursor position to others
      if (this.state.binding && this.state.binding.localPresence) {
        this.state.binding.localPresence.submit(e.selection, (err) => {
          if (err) throw err;
        });
      }
    });

    this.setState({ editor, monaco });
  };

  editorOnChange = (newValue, e) => {
    if (this.state.binding) {
      this.state.binding._inputListener(newValue, e);
    }
    this.setState({ code: newValue });
  };

  handleRun = () => {
    this.setState({ runCodeDisabled: true });
    const code = this.state.editor.getValue();
    
    axios
      .post(serverURL + "/code/run", {
        code: code,
        input: this.state.input,
        id: this.props.match.params.id,
        lang: this.state.editor.getModel().getLanguageIdentifier().language,
      })
      .then((response) => {
        if (this.state.binding) {
          this.state.binding._inoutListener(
            this.state.output,
            response.data,
            "output"
          );
        }
        this.setState({ output: response.data, runCodeDisabled: false });
        notification.success({
          message: "✅ Code executed successfully",
        });
      })
      .catch((err) => {
        if (!err.response) {
          notification.error({
            message: "❌ Execution Error",
            description: err.toString(),
          });
        } else if (err.response.status === 400) {
          if (this.state.binding) {
            this.state.binding._inoutListener(
              this.state.output,
              err.response.data.error || err.response.data,
              "output"
            );
          }
          this.setState({ 
            output: err.response.data.error || err.response.data, 
            runCodeDisabled: false 
          });
          notification.error({
            message: "❌ Runtime Error",
          });
        }
        this.setState({ runCodeDisabled: false });
      });
  };

  handleInput = (e) => {
    if (this.state.binding) {
      this.state.binding._inoutListener(
        this.state.input,
        e.target.value,
        "input"
      );
    }
    this.setState({ input: e.target.value });
  };

  handleLang = (value) => {
    if (this.state.binding) {
      this.state.binding._inoutListener(this.state.lang, value, "lang");
    }
    this.setState({ lang: value });
  };

  handleVideoChat = () => {
    this.setState({ videoChat: !this.state.videoChat });
  };

  render() {
    const {
      videoChat,
      lang,
      code,
      input,
      output,
      runCodeDisabled,
      isLoading,
    } = this.state;
    
    return (
      <React.Fragment>
        {isLoading && <Loader />}
        <EditorComponent
          videoChat={videoChat}
          lang={lang}
          code={code}
          input={input}
          output={output}
          runCodeDisabled={runCodeDisabled}
          readOnly={isLoading}
          handleVideoChat={this.handleVideoChat}
          editorDidMount={this.editorDidMount}
          editorOnChange={this.editorOnChange}
          handleLang={this.handleLang}
          handleRun={this.handleRun}
          handleInput={this.handleInput}
        />
      </React.Fragment>
    );
  }
}

export default Editor;