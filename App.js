import React, { createContext, useState, useCallback, useEffect } from 'react';
import './App.css';
import { BrowserRouter, Switch, Route } from 'react-router-dom';
import { notification, Modal } from 'antd';
import { ExclamationCircleOutlined } from '@ant-design/icons';
import Editor from './Containers/Editor';
import Home from './Containers/Home';

/**
 * App Context for managing collaborative code editor state
 * Stores user info, session data, and collaboration settings
 */
export const AppContext = createContext();

/**
 * Error Boundary Component
 * Catches errors in child components and displays fallback UI
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { 
      hasError: false, 
      error: null,
      errorInfo: null 
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('❌ Error caught by boundary:', error, errorInfo);
    this.setState({
      error: error,
      errorInfo: errorInfo
    });
  }

  resetError = () => {
    this.setState({ 
      hasError: false, 
      error: null,
      errorInfo: null 
    });
    window.location.href = '/';
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-container">
          <div className="error-content">
            <ExclamationCircleOutlined className="error-icon" />
            <h1>⚠️ Oops! Something went wrong</h1>
            <p className="error-message">
              {this.state.error?.message || 'An unexpected error occurred'}
            </p>
            {process.env.NODE_ENV === 'development' && (
              <details style={{ 
                marginTop: '20px', 
                color: '#666',
                textAlign: 'left',
                maxWidth: '600px',
                margin: '20px auto'
              }}>
                <summary>Error Details</summary>
                <pre style={{ 
                  background: '#f5f5f5', 
                  padding: '10px',
                  borderRadius: '4px',
                  overflow: 'auto',
                  maxHeight: '300px'
                }}>
                  {this.state.error?.toString()}
                  {'\n\n'}
                  {this.state.errorInfo?.componentStack}
                </pre>
              </details>
            )}
            <button 
              onClick={this.resetError}
              className="btn_primary error-reset-btn"
            >
              🏠 Go Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * Connection Status Component
 * Displays real-time connection status
 */
const ConnectionStatus = ({ isConnected }) => {
  return (
    <div className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`}>
      <span className="status-dot"></span>
      <span className="status-text">
        {isConnected ? '🟢 Connected' : '🔴 Disconnected'}
      </span>
    </div>
  );
};

/**
 * Main App Component
 * Handles routing, state management, and collaboration features
 */
function App() {
  // ==================== STATE ====================
  
  const [user, setUser] = useState(() => {
    // Initialize user from localStorage
    try {
      const savedUser = localStorage.getItem('collaborativeEditorUser');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch (err) {
      console.error('Error loading user from localStorage:', err);
      return null;
    }
  });

  const [sessionData, setSessionData] = useState({
    id: null,
    participants: [],
    createdAt: null,
    lastActivity: null,
  });

  const [connectionStatus, setConnectionStatus] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [activeCollaborators, setActiveCollaborators] = useState([]);
  const [syncStatus, setSyncStatus] = useState('synced'); // 'syncing', 'synced', 'error'

  // ==================== HANDLERS ====================

  /**
   * Generate unique user ID
   */
  const generateUserId = useCallback(() => {
    return `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }, []);

  /**
   * Initialize user session
   */
  const initializeUser = useCallback((userId = null, userName = null) => {
    const newUserId = userId || generateUserId();
    const newUserName = userName || `User_${newUserId.slice(-4).toUpperCase()}`;
    
    const userData = {
      id: newUserId,
      name: newUserName,
      color: generateUserColor(newUserId),
      joinedAt: new Date().toISOString(),
      isActive: true,
    };

    setUser(userData);
    localStorage.setItem('collaborativeEditorUser', JSON.stringify(userData));
    
    console.log('✅ User initialized:', userData);
    return userData;
  }, [generateUserId]);

  /**
   * Generate unique color for user cursor
   */
  const generateUserColor = useCallback((userId) => {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A',
      '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2',
      '#F8B88B', '#81C784', '#E57373', '#64B5F6'
    ];
    
    const hash = userId.split('').reduce((acc, char) => {
      return ((acc << 5) - acc) + char.charCodeAt(0);
    }, 0);
    
    return colors[Math.abs(hash) % colors.length];
  }, []);

  /**
   * Start collaborative session
   */
  const startSession = useCallback((sessionId) => {
    setIsLoading(true);
    
    try {
      const newSessionData = {
        id: sessionId,
        participants: [user],
        createdAt: new Date().toISOString(),
        lastActivity: new Date().toISOString(),
      };

      setSessionData(newSessionData);
      setActiveCollaborators([user]);
      
      // Save session to localStorage
      localStorage.setItem(`session_${sessionId}`, JSON.stringify(newSessionData));
      
      notification.success({
        message: '🚀 Session Started',
        description: `Session ID: ${sessionId}`,
        duration: 3,
      });

      console.log('✅ Session started:', newSessionData);
    } catch (error) {
      console.error('❌ Error starting session:', error);
      notification.error({
        message: '❌ Session Error',
        description: 'Failed to start session. Please try again.',
        duration: 3,
      });
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  /**
   * Add collaborator to active session
   */
  const addCollaborator = useCallback((collaboratorUser) => {
    setActiveCollaborators(prev => {
      const exists = prev.some(c => c.id === collaboratorUser.id);
      if (exists) return prev;
      
      notification.info({
        message: '👥 Collaborator Joined',
        description: `${collaboratorUser.name} joined the session`,
        duration: 2,
      });
      
      return [...prev, collaboratorUser];
    });
  }, []);

  /**
   * Remove collaborator from active session
   */
  const removeCollaborator = useCallback((collaboratorId) => {
    setActiveCollaborators(prev => {
      const collaborator = prev.find(c => c.id === collaboratorId);
      if (collaborator) {
        notification.info({
          message: '👋 Collaborator Left',
          description: `${collaborator.name} left the session`,
          duration: 2,
        });
      }
      return prev.filter(c => c.id !== collaboratorId);
    });
  }, []);

  /**
   * Update session activity timestamp
   */
  const updateSessionActivity = useCallback(() => {
    setSessionData(prev => ({
      ...prev,
      lastActivity: new Date().toISOString(),
    }));
  }, []);

  /**
   * Show notification
   */
  const showNotification = useCallback((type, message, description = '') => {
    const icons = {
      success: '✅',
      error: '❌',
      info: 'ℹ️',
      warning: '⚠️'
    };

    notification[type]({
      message: `${icons[type]} ${message}`,
      description,
      duration: 3,
    });
  }, []);

  /**
   * Handle connection status change
   */
  const handleConnectionStatusChange = useCallback((isConnected) => {
    setConnectionStatus(isConnected);
    
    if (isConnected) {
      showNotification('success', 'Connected', 'Re-connected to server');
      setSyncStatus('synced');
    } else {
      showNotification('warning', 'Disconnected', 'Lost connection to server');
      setSyncStatus('error');
    }
  }, [showNotification]);

  /**
   * Handle sync status change
   */
  const updateSyncStatus = useCallback((status) => {
    setSyncStatus(status);
  }, []);

  /**
   * End session
   */
  const endSession = useCallback(() => {
    Modal.confirm({
      title: 'End Session?',
      icon: <ExclamationCircleOutlined />,
      content: 'Are you sure you want to end this collaborative session?',
      okText: 'Yes',
      cancelText: 'No',
      onOk() {
        setSessionData({
          id: null,
          participants: [],
          createdAt: null,
          lastActivity: null,
        });
        setActiveCollaborators([]);
        
        showNotification('info', 'Session Ended', 'The collaborative session has ended');
        console.log('✅ Session ended');
      },
    });
  }, [showNotification]);

  /**
   * Clear all data
   */
  const clearAllData = useCallback(() => {
    Modal.confirm({
      title: 'Clear All Data?',
      icon: <ExclamationCircleOutlined />,
      content: 'This will clear all saved data. This action cannot be undone.',
      okText: 'Yes',
      cancelText: 'No',
      okButtonProps: { danger: true },
      onOk() {
        localStorage.clear();
        setUser(null);
        setSessionData({
          id: null,
          participants: [],
          createdAt: null,
          lastActivity: null,
        });
        setActiveCollaborators([]);
        
        showNotification('success', 'Data Cleared', 'All data has been cleared');
        window.location.href = '/';
      },
    });
  }, [showNotification]);

  // ==================== EFFECTS ====================

  /**
   * Initialize user on app load
   */
  useEffect(() => {
    if (!user) {
      initializeUser();
    }
  }, []);

  /**
   * Handle online/offline events
   */
  useEffect(() => {
    const handleOnline = () => handleConnectionStatusChange(true);
    const handleOffline = () => handleConnectionStatusChange(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [handleConnectionStatusChange]);

  /**
   * Handle page unload
   */
  useEffect(() => {
    const handleBeforeUnload = (event) => {
      if (sessionData.id && activeCollaborators.length > 1) {
        event.preventDefault();
        event.returnValue = 'Your collaborators are still connected. Are you sure?';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [sessionData, activeCollaborators]);

  // ==================== CONTEXT VALUE ====================

  const appContextValue = {
    // User
    user,
    initializeUser,
    generateUserColor,

    // Session
    sessionData,
    startSession,
    endSession,
    updateSessionActivity,

    // Collaborators
    activeCollaborators,
    addCollaborator,
    removeCollaborator,

    // Connection
    connectionStatus,
    handleConnectionStatusChange,
    syncStatus,
    updateSyncStatus,

    // Notifications
    showNotification,

    // Utilities
    clearAllData,
    isLoading,
  };

  // ==================== RENDER ====================

  return (
    <ErrorBoundary>
      <AppContext.Provider value={appContextValue}>
        <div className="App">
          {/* Connection Status Indicator */}
          <ConnectionStatus isConnected={connectionStatus} />

          {/* Router */}
          <BrowserRouter>
            <Switch>
              {/* Home Route - Landing page */}
              <Route path='/' exact component={Home} />
              
              {/* Editor Route - Collaborative editor */}
              <Route path='/:id' exact component={Editor} />
              
              {/* Catch-all route */}
              <Route render={() => <Home />} />
            </Switch>
          </BrowserRouter>
        </div>
      </AppContext.Provider>
    </ErrorBoundary>
  );
}

export default App;