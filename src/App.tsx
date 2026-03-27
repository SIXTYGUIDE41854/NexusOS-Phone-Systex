import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, 
  Battery, 
  Wifi, 
  Signal, 
  Home, 
  ChevronLeft, 
  Globe, 
  MessageSquare, 
  Camera, 
  Settings, 
  Calendar,
  Clock,
  ExternalLink,
  Loader2,
  Youtube,
  History,
  Trash2,
  User,
  Bell,
  Shield,
  Smartphone,
  Lock,
  Unlock,
  Image as ImageIcon,
  Play,
  Video,
  Music,
  PlayCircle,
  Pause,
  SkipBack,
  SkipForward,
  Users,
  Plus,
  X,
  Edit2,
  Phone,
  Mail,
  Moon,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from './lib/utils';
import { performSearch, searchYouTube, fetchHomeFeed } from './services/geminiService';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  orderBy, 
  serverTimestamp,
  deleteDoc,
  updateDoc,
  or
} from './firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';

// --- Error Handling ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// --- Types ---
type AppId = 'home' | 'search' | 'messages' | 'camera' | 'settings' | 'browser' | 'youtube' | 'history' | 'gallery' | 'spotify' | 'contacts';

interface UserProfile {
  uid: string;
  email: string;
  name: string;
  apexNumber: string;
  createdAt: number;
  lastUpdatedNameAt: number;
  isWifiEnabled: boolean;
}

interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  timestamp: any;
}

interface SearchResult {
  text: string;
  sources: { title: string; url: string }[];
}

interface YouTubeVideo {
  title: string;
  channel: string;
  description: string;
  url: string;
}

interface HistoryItem {
  id: string;
  query: string;
  timestamp: number;
  type: 'search' | 'youtube';
}

interface Contact {
  id: string;
  name: string;
  apexNumber: string;
  email?: string;
  notes?: string;
  photoURL?: string;
  createdAt: number;
}

// --- Components ---

const StatusBar = ({ isWifiEnabled, batteryLevel, isCharging, isDarkMode }: { isWifiEnabled: boolean, batteryLevel: number, isCharging: boolean, isDarkMode: boolean }) => {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={cn(
      "flex justify-between items-center px-6 py-2 text-xs font-medium transition-colors z-50",
      isDarkMode ? "text-white/90" : "text-black/80"
    )}>
      <span>{time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      <div className="flex items-center gap-1.5">
        <Signal size={14} />
        {isWifiEnabled ? <Wifi size={14} /> : <div className="w-[14px] h-[14px] relative"><Wifi size={14} className="opacity-30" /><div className="absolute inset-0 flex items-center justify-center"><div className={cn("w-full h-[1px] rotate-45", isDarkMode ? "bg-white/50" : "bg-black/50")} /></div></div>}
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-bold">{batteryLevel}%</span>
          <div className="relative">
            <Battery size={14} className={cn("rotate-90", batteryLevel < 20 && !isCharging ? "text-red-500" : isDarkMode ? "text-white/90" : "text-black/80")} />
            {isCharging && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-1 h-2 bg-green-500 rounded-full animate-pulse" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const PhotosIcon = () => (
  <div className="w-full h-full bg-white rounded-xl flex items-center justify-center overflow-hidden relative">
    <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
      <div className="bg-red-400 opacity-80" />
      <div className="bg-yellow-400 opacity-80" />
      <div className="bg-green-400 opacity-80" />
      <div className="bg-blue-400 opacity-80" />
    </div>
    <div className="z-10 bg-white/20 backdrop-blur-sm p-1 rounded-full">
      <ImageIcon size={20} className="text-white drop-shadow-md" />
    </div>
  </div>
);

const AppIcon = ({ 
  icon: Icon, 
  label, 
  color, 
  onClick,
  customIcon,
  isDarkMode
}: { 
  icon?: any, 
  label: string, 
  color?: string, 
  onClick: () => void,
  customIcon?: React.ReactNode,
  isDarkMode?: boolean
}) => (
  <button 
    onClick={onClick}
    className="flex flex-col items-center gap-1 group active:scale-90 transition-transform"
  >
    <div className={cn(
      "w-14 h-14 rounded-2xl flex items-center justify-center shadow-sm transition-all group-hover:shadow-md",
      color || (isDarkMode ? "bg-zinc-800" : "bg-white")
    )}>
      {customIcon ? customIcon : <Icon size={28} className={cn(color ? "text-white" : isDarkMode ? "text-white" : "text-black")} />}
    </div>
    <span className={cn("text-[11px] font-medium transition-colors drop-shadow-sm", isDarkMode ? "text-white/90" : "text-black/70")}>{label}</span>
  </button>
);

const SpotifyWidget = ({ user, track, onClick, isDarkMode }: { user: any, track: any, onClick: () => void, isDarkMode: boolean }) => {
  if (!user) return null;
  return (
    <motion.div 
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={onClick}
      className={cn(
        "col-span-4 backdrop-blur-xl rounded-3xl p-4 flex items-center gap-4 border cursor-pointer active:scale-[0.98] transition-transform mb-4",
        isDarkMode ? "bg-black/40 border-white/10" : "bg-white/40 border-black/5"
      )}
    >
      <div className="relative">
        {track ? (
          <img src={track.album.images[0].url} alt="Album" className="w-12 h-12 rounded-lg shadow-lg" referrerPolicy="no-referrer" />
        ) : (
          <div className="w-12 h-12 bg-[#1DB954] rounded-lg flex items-center justify-center">
            <Music size={24} className="text-black" />
          </div>
        )}
        <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-black rounded-full flex items-center justify-center border border-white/10">
          <Music size={10} className="text-[#1DB954]" />
        </div>
      </div>
      <div className="flex-1 overflow-hidden">
        <p className="text-[10px] font-bold text-[#1DB954] uppercase tracking-wider">Spotify</p>
        <h3 className={cn("text-sm font-bold truncate", isDarkMode ? "text-white" : "text-black")}>
          {track ? track.name : `Hi, ${user.display_name}`}
        </h3>
        <p className={cn("text-xs truncate", isDarkMode ? "text-white/60" : "text-black/60")}>
          {track ? track.artists.map((a: any) => a.name).join(', ') : 'Ready to listen?'}
        </p>
      </div>
      {track && (
        <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-black shadow-sm">
          <Pause size={16} fill="black" />
        </div>
      )}
    </motion.div>
  );
};

interface GalleryItem {
  id: string;
  type: 'photo' | 'video';
  url: string;
  timestamp: number;
  isDeleted: boolean;
}

export default function App() {
  const [isPoweredOn, setIsPoweredOn] = useState(true);
  const [isBooting, setIsBooting] = useState(false);
  const [batteryLevel, setBatteryLevel] = useState(100);
  const [isCharging, setIsCharging] = useState(false);
  const [activeApp, setActiveApp] = useState<AppId>('home');
  const [isLocked, setIsLocked] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [ytQuery, setYtQuery] = useState('');
  const [ytResults, setYtResults] = useState<YouTubeVideo[]>([]);
  const [ytHomeFeed, setYtHomeFeed] = useState<YouTubeVideo[]>([]);
  const [isYtSearching, setIsYtSearching] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<YouTubeVideo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    const saved = localStorage.getItem('nexus_history');
    return saved ? JSON.parse(saved) : [];
  });
  const [gallery, setGallery] = useState<GalleryItem[]>(() => {
    const saved = localStorage.getItem('nexus_gallery');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      
      // Migrate old string array to new object array if necessary
      if (parsed.length > 0 && typeof parsed[0] === 'string') {
        return parsed.map((url: string, i: number) => ({
          id: `legacy-${i}-${Date.now()}`,
          type: 'photo',
          url,
          timestamp: Date.now(),
          isDeleted: false
        }));
      }
      return parsed;
    } catch (e) {
      console.error("Failed to parse gallery:", e);
      return [];
    }
  });
  const [selectedGalleryItem, setSelectedGalleryItem] = useState<GalleryItem | null>(null);
  const [showGalleryOptions, setShowGalleryOptions] = useState(false);
  const [viewingDeleted, setViewingDeleted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [spotifyUser, setSpotifyUser] = useState<any>(null);
  const [spotifyPlaylists, setSpotifyPlaylists] = useState<any[]>([]);
  const [spotifyTrack, setSpotifyTrack] = useState<any>(null);
  const [isSpotifyLoading, setIsSpotifyLoading] = useState(false);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isAddingContact, setIsAddingContact] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [contactSearch, setContactSearch] = useState('');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('nexus_dark_mode');
    return saved === 'true';
  });
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardTarget, setKeyboardTarget] = useState<{ value: string, setValue: (v: string) => void } | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<Contact | null>(null);

  useEffect(() => {
    localStorage.setItem('nexus_dark_mode', isDarkMode.toString());
  }, [isDarkMode]);

  const Keyboard = ({ onKeyPress, onClose }: { onKeyPress: (key: string) => void, onClose: () => void }) => {
    const rows = [
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
      ['shift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'backspace'],
      ['123', 'space', 'return']
    ];

    return (
      <motion.div 
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        className={cn(
          "fixed bottom-0 left-0 right-0 z-[100] p-2 pb-8 flex flex-col gap-2 transition-colors",
          isDarkMode ? "bg-zinc-900/95 backdrop-blur-xl border-t border-zinc-800" : "bg-zinc-200/95 backdrop-blur-xl border-t border-zinc-300"
        )}
      >
        <div className="flex justify-end px-2">
          <button onClick={onClose} className={cn("text-xs font-bold uppercase tracking-wider", isDarkMode ? "text-zinc-400" : "text-zinc-500")}>Done</button>
        </div>
        {rows.map((row, i) => (
          <div key={i} className="flex justify-center gap-1.5">
            {row.map((key) => (
              <button
                key={key}
                onClick={() => onKeyPress(key)}
                className={cn(
                  "h-11 rounded-md flex items-center justify-center text-sm font-medium shadow-sm active:scale-95 transition-all",
                  key === 'space' ? "flex-[5]" : 
                  key === 'return' || key === 'shift' || key === 'backspace' || key === '123' ? "flex-[1.5]" : "flex-1",
                  isDarkMode ? "bg-zinc-700 text-white active:bg-zinc-600" : "bg-white text-zinc-900 active:bg-zinc-100"
                )}
              >
                {key === 'backspace' ? <Trash2 size={16} /> : 
                 key === 'shift' ? <Unlock size={16} /> : 
                 key === 'space' ? "" : 
                 key === 'return' ? "return" : key}
              </button>
            ))}
          </div>
        ))}
      </motion.div>
    );
  };
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isOnboarding, setIsOnboarding] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [onboardingData, setOnboardingData] = useState({
    name: '',
    email: '',
    apexNumber: ''
  });
  const [apexOptions, setApexOptions] = useState<string[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isWifiEnabled, setIsWifiEnabled] = useState(true);
  const [homeWallpaper, setHomeWallpaper] = useState<string>(() => localStorage.getItem('apex_home_wallpaper') || 'bg-white');
  const [lockWallpaper, setLockWallpaper] = useState<string>(() => localStorage.getItem('apex_lock_wallpaper') || 'bg-gradient-to-b from-blue-400 to-indigo-600');
  const [settingsView, setSettingsView] = useState<'main' | 'wallpaper'>('main');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const notificationSoundRef = useRef<HTMLAudioElement | null>(null);
  const isInitialMessagesLoad = useRef(true);

  useEffect(() => {
    notificationSoundRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
  }, []);

  // --- Battery Logic ---
  useEffect(() => {
    const drainInterval = setInterval(() => {
      if (!isCharging && isPoweredOn) {
        setBatteryLevel(prev => {
          if (prev <= 1) {
            setIsPoweredOn(false);
            return 0;
          }
          return prev - 1;
        });
      } else if (isCharging) {
        setBatteryLevel(prev => {
          if (prev >= 100) return 100;
          return prev + 2;
        });
      }
    }, 10000); // Drain 1% every 10 seconds for demo

    return () => clearInterval(drainInterval);
  }, [isCharging, isPoweredOn]);

  const handlePowerOn = () => {
    if (batteryLevel > 0) {
      setIsBooting(true);
      setTimeout(() => {
        setIsBooting(false);
        setIsPoweredOn(true);
      }, 3000);
    }
  };

  const handlePowerOff = () => {
    setIsPoweredOn(false);
    setActiveApp('home');
  };

  useEffect(() => {
    localStorage.setItem('nexus_history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    localStorage.setItem('nexus_gallery', JSON.stringify(gallery));
  }, [gallery]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const profile = await fetchUserProfile(firebaseUser.uid);
        if (profile) {
          setUserProfile(profile);
          setIsWifiEnabled(profile.isWifiEnabled ?? true);
          setIsOnboarding(false);
        } else {
          setIsOnboarding(true);
          setOnboardingData(prev => ({ ...prev, email: firebaseUser.email || '' }));
          generateApexOptions();
        }
      } else {
        setUserProfile(null);
        setIsOnboarding(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const fetchUserProfile = async (uid: string) => {
    const docRef = doc(db, 'users', uid);
    const docSnap = await getDoc(docRef);
    return docSnap.exists() ? docSnap.data() as UserProfile : null;
  };

  const generateApexOptions = () => {
    const options = Array.from({ length: 3 }, () => {
      return Math.floor(Math.random() * 90000000000 + 10000000000).toString();
    });
    setApexOptions(options);
  };

  const handleOnboardingSubmit = async () => {
    if (!user || !onboardingData.name || !onboardingData.apexNumber) return;
    
    const profile: UserProfile = {
      uid: user.uid,
      email: onboardingData.email,
      name: onboardingData.name,
      apexNumber: onboardingData.apexNumber,
      createdAt: Date.now(),
      lastUpdatedNameAt: Date.now(),
      isWifiEnabled: true
    };

    try {
      await setDoc(doc(db, 'users', user.uid), profile);
      setUserProfile(profile);
      setIsOnboarding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  useEffect(() => {
    if (!user) {
      setContacts([]);
      return;
    }
    const q = query(collection(db, 'users', user.uid, 'contacts'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const contactsList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Contact));
      setContacts(contactsList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/contacts`);
    });
    return () => unsubscribe();
  }, [user]);

  const addContact = async (data: Omit<Contact, 'id' | 'createdAt'>) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'users', user.uid, 'contacts'), {
        ...data,
        createdAt: Date.now()
      });
      setIsAddingContact(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/contacts`);
    }
  };

  const updateContact = async (id: string, data: Partial<Contact>) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'contacts', id), data);
      setEditingContact(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}/contacts/${id}`);
    }
  };

  const deleteContact = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'contacts', id));
      setSelectedContact(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/contacts/${id}`);
    }
  };

  useEffect(() => {
    if (!userProfile) return;
    const q = query(
      collection(db, 'messages'),
      or(
        where('receiverId', '==', userProfile.apexNumber),
        where('senderId', '==', userProfile.apexNumber)
      ),
      orderBy('timestamp', 'asc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message));
      
      // Play notification sound for new messages if not in messages app
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const newMsg = change.doc.data() as Message;
          // Only play if it's a new message (not initial load) and we're not in messages app
          // AND it's an incoming message
          if (!isInitialMessagesLoad.current && !snapshot.metadata.hasPendingWrites && activeApp !== 'messages' && newMsg.receiverId === userProfile.apexNumber) {
            notificationSoundRef.current?.play().catch(e => console.log('Audio play failed:', e));
          }
        }
      });

      setMessages(msgs);
      isInitialMessagesLoad.current = false;
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'messages');
    });
    return () => unsubscribe();
  }, [userProfile]);

  const sendMessage = async (receiverNumber: string, text: string) => {
    if (!userProfile) return;
    try {
      await addDoc(collection(db, 'messages'), {
        senderId: userProfile.apexNumber,
        receiverId: receiverNumber,
        text,
        timestamp: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'messages');
    }
  };

  useEffect(() => {
    localStorage.setItem('apex_home_wallpaper', homeWallpaper);
  }, [homeWallpaper]);

  useEffect(() => {
    localStorage.setItem('apex_lock_wallpaper', lockWallpaper);
  }, [lockWallpaper]);

  const toggleWifi = async () => {
    if (!userProfile) return;
    const newStatus = !isWifiEnabled;
    setIsWifiEnabled(newStatus);
    try {
      await setDoc(doc(db, 'users', userProfile.uid), { isWifiEnabled: newStatus }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userProfile.uid}`);
    }
  };

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error("Login failed:", err);
    }
  };

  const addToHistory = (query: string, type: 'search' | 'youtube') => {
    const newItem: HistoryItem = {
      id: Math.random().toString(36).substr(2, 9),
      query,
      timestamp: Date.now(),
      type
    };
    setHistory(prev => [newItem, ...prev].slice(0, 50));
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setError(null);
    try {
      const result = await performSearch(searchQuery);
      setSearchResult(result);
      addToHistory(searchQuery, 'search');
    } catch (err) {
      console.error(err);
      setError("Failed to fetch results. Please try again.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleYtSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!ytQuery.trim()) return;

    setIsYtSearching(true);
    setError(null);
    try {
      const results = await searchYouTube(ytQuery);
      setYtResults(results);
      addToHistory(ytQuery, 'youtube');
    } catch (err) {
      console.error(err);
      setError("Failed to fetch YouTube results.");
    } finally {
      setIsYtSearching(false);
    }
  };

  useEffect(() => {
    if (activeApp === 'youtube' && ytHomeFeed.length === 0) {
      fetchYtHomeFeed();
    }
  }, [activeApp]);

  const fetchYtHomeFeed = async () => {
    setIsYtSearching(true);
    try {
      const results = await fetchHomeFeed();
      setYtHomeFeed(results);
    } catch (err) {
      console.error("Failed to fetch YouTube home feed:", err);
    } finally {
      setIsYtSearching(false);
    }
  };

  const fetchSpotifyData = React.useCallback(async () => {
    setIsSpotifyLoading(true);
    setSpotifyError(null);
    try {
      const [userRes, playlistsRes, trackRes] = await Promise.all([
        fetch('/api/spotify/me'),
        fetch('/api/spotify/playlists'),
        fetch('/api/spotify/currently-playing')
      ]);
      
      if (userRes.status === 401) {
        setSpotifyUser(null);
        setSpotifyPlaylists([]);
        setSpotifyTrack(null);
        return;
      }

      const safeJson = async (res: Response) => {
        const contentType = res.headers.get("content-type");
        if (contentType && contentType.includes("application/json")) {
          return await res.json();
        }
        return null;
      };

      if (userRes.ok) {
        const userData = await safeJson(userRes);
        if (userData) setSpotifyUser(userData);
      } else {
        const errData = await safeJson(userRes);
        setSpotifyError(errData?.error || `Failed to fetch Spotify user (${userRes.status})`);
      }

      if (playlistsRes.ok) {
        const data = await safeJson(playlistsRes);
        if (data) setSpotifyPlaylists(data.items || []);
      }
      
      if (trackRes.ok) {
        const data = await safeJson(trackRes);
        if (data) setSpotifyTrack(data.item || null);
      }
    } catch (err) {
      console.error("Failed to fetch Spotify data:", err);
      setSpotifyError("Network error connecting to Spotify");
    } finally {
      setIsSpotifyLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SPOTIFY_AUTH_SUCCESS') {
        fetchSpotifyData();
      }
    };
    window.addEventListener('message', handleMessage);
    
    // Initial fetch to check if already logged in
    fetchSpotifyData();
    
    return () => window.removeEventListener('message', handleMessage);
  }, [fetchSpotifyData]);

  useEffect(() => {
    if (activeApp === 'spotify') {
      fetchSpotifyData();
      // Poll for currently playing track every 30 seconds
      const interval = setInterval(fetchSpotifyData, 30000);
      return () => clearInterval(interval);
    }
  }, [activeApp, fetchSpotifyData]);

  const handleSpotifyConnect = async () => {
    setSpotifyError(null);
    try {
      const res = await fetch('/api/auth/spotify/url');
      const data = await res.json();
      
      if (!res.ok) {
        setSpotifyError(data.error || "Failed to initiate Spotify connection");
        return;
      }

      if (data.url) {
        const authWindow = window.open(data.url, 'spotify_auth', 'width=600,height=700');
        if (!authWindow) {
          setSpotifyError("Popup blocked! Please allow popups for this site to connect Spotify.");
        }
      } else {
        setSpotifyError("Spotify auth URL not received");
      }
    } catch (err) {
      console.error("Failed to get Spotify auth URL:", err);
      setSpotifyError("Network error starting Spotify connection");
    }
  };

  const handleSpotifyLogout = async () => {
    await fetch('/api/spotify/logout', { method: 'POST' });
    setSpotifyUser(null);
    setSpotifyPlaylists([]);
    setSpotifyTrack(null);
    setSpotifyError(null);
  };

  const takePicture = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        setGallery(prev => [{
          id: Math.random().toString(36).substr(2, 9),
          type: 'photo',
          url: dataUrl,
          timestamp: Date.now(),
          isDeleted: false
        }, ...prev]);
        
        // Flash effect
        const flash = document.createElement('div');
        flash.className = 'absolute inset-0 bg-white z-50 animate-pulse';
        video.parentElement?.appendChild(flash);
        setTimeout(() => flash.remove(), 200);
      }
    }
  };

  const startRecording = () => {
    if (cameraStream) {
      recordedChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(cameraStream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        setGallery(prev => [{
          id: Math.random().toString(36).substr(2, 9),
          type: 'video',
          url: url,
          timestamp: Date.now(),
          isDeleted: false
        }, ...prev]);
      };
      mediaRecorder.start();
      mediaRecorderRef.current = mediaRecorder;
      setIsRecording(true);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const deleteItem = (id: string) => {
    setGallery(prev => prev.map(item => item.id === id ? { ...item, isDeleted: true } : item));
    setSelectedGalleryItem(null);
    setShowGalleryOptions(false);
  };

  const restoreItem = (id: string) => {
    setGallery(prev => prev.map(item => item.id === id ? { ...item, isDeleted: false } : item));
    setSelectedGalleryItem(null);
    setShowGalleryOptions(false);
  };

  const permanentlyDeleteItem = (id: string) => {
    setGallery(prev => prev.filter(item => item.id !== id));
    setSelectedGalleryItem(null);
    setShowGalleryOptions(false);
  };

  const startCamera = async () => {
    if (cameraStream) return;
    setError(null);
    try {
      // Try with audio first
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'user' },
          audio: true 
        });
        setCameraStream(stream);
      } catch (audioErr) {
        console.warn("Camera with audio failed, trying video only:", audioErr);
        // Fallback to video only if audio fails
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'user' },
          audio: false 
        });
        setCameraStream(stream);
      }
    } catch (err) {
      console.error("Camera error:", err);
      setError("Could not access camera. Please check permissions.");
    }
  };

  useEffect(() => {
    if (cameraStream && videoRef.current) {
      videoRef.current.srcObject = cameraStream;
    }
  }, [cameraStream, activeApp]);

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
  };

  useEffect(() => {
    if (activeApp === 'camera') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [activeApp]);

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem('nexus_history');
  };

  const clearGallery = () => {
    setGallery([]);
    localStorage.removeItem('nexus_gallery');
  };

  const closeApp = () => {
    setActiveApp('home');
    setSelectedVideo(null);
    setSelectedConversation(null);
  };

  const getYoutubeId = (url: string) => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-4 font-sans">
      {/* Phone Frame */}
      <div className={cn(
        "relative w-[375px] h-[812px] rounded-[55px] shadow-[0_0_0_12px_#1a1a1a,0_20px_50px_rgba(0,0,0,0.2)] overflow-hidden flex flex-col border-[8px] border-[#1a1a1a] transition-colors",
        isDarkMode ? "bg-black" : "bg-white"
      )}>
        
        {/* Notch */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-7 bg-[#1a1a1a] rounded-b-3xl z-50 flex items-center justify-center">
          <div className="w-12 h-1 bg-white/10 rounded-full" />
        </div>

        {/* Power Button */}
        <button 
          onClick={() => isPoweredOn ? handlePowerOff() : handlePowerOn()}
          className="absolute -right-[12px] top-32 w-[4px] h-16 bg-[#1a1a1a] rounded-r-md z-50 active:scale-95 transition-transform"
        />

        {/* Volume Buttons */}
        <div className="absolute -left-[12px] top-24 flex flex-col gap-4 z-50">
          <button className="w-[4px] h-12 bg-[#1a1a1a] rounded-l-md active:scale-95 transition-transform" />
          <button className="w-[4px] h-12 bg-[#1a1a1a] rounded-l-md active:scale-95 transition-transform" />
        </div>

        {/* Charging Toggle (Hidden for Demo) */}
        <button 
          onClick={() => setIsCharging(!isCharging)}
          className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-8 h-8 opacity-0 z-[100]"
        />

        <StatusBar isWifiEnabled={isWifiEnabled} batteryLevel={batteryLevel} isCharging={isCharging} isDarkMode={isDarkMode} />

        {/* Hidden Canvas for Photo Capture */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Screen Content */}
        <main className="flex-1 relative overflow-hidden bg-black">
          <AnimatePresence>
            {!isPoweredOn && !isBooting && (
              <motion.div 
                key="off-screen"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-[200] bg-black flex flex-col items-center justify-center gap-4"
              >
                {batteryLevel === 0 && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: [0.2, 0.8, 0.2], scale: [0.8, 1, 0.8] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                    className="flex flex-col items-center gap-2"
                  >
                    <Battery size={48} className="text-red-500 rotate-90" />
                    <div className="w-1 h-4 bg-red-500 rounded-full" />
                    <p className="text-red-500 text-xs font-bold mt-4">Connect to Power</p>
                  </motion.div>
                )}
              </motion.div>
            )}

            {isBooting && (
              <motion.div 
                key="boot-screen"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-[200] bg-black flex flex-col items-center justify-center"
              >
                <motion.div
                  initial={{ scale: 0.5, opacity: 0, rotate: -10 }}
                  animate={{ 
                    scale: [0.5, 1.1, 1], 
                    opacity: 1, 
                    rotate: 0,
                    filter: ["blur(10px)", "blur(0px)"]
                  }}
                  transition={{ duration: 1.5, ease: "easeOut" }}
                  className="relative flex flex-col items-center"
                >
                  {/* Stylized Apex Logo */}
                  <div className="relative w-32 h-32 flex items-center justify-center">
                    <motion.div 
                      animate={{ 
                        boxShadow: ["0 0 20px rgba(0,255,255,0)", "0 0 40px rgba(0,255,255,0.4)", "0 0 20px rgba(0,255,255,0)"] 
                      }}
                      transition={{ repeat: Infinity, duration: 2 }}
                      className="absolute inset-0 rounded-full border-2 border-cyan-500/20"
                    />
                    <svg viewBox="0 0 100 100" className="w-24 h-24 drop-shadow-[0_0_15px_rgba(0,255,255,0.5)]">
                      <motion.path
                        d="M50 10 L90 90 L10 90 Z"
                        fill="none"
                        stroke="url(#apex-gradient)"
                        strokeWidth="4"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 2, ease: "easeInOut" }}
                      />
                      <motion.path
                        d="M30 70 L70 70"
                        fill="none"
                        stroke="url(#apex-gradient)"
                        strokeWidth="4"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 1, delay: 1, ease: "easeInOut" }}
                      />
                      <defs>
                        <linearGradient id="apex-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#00f2ff" />
                          <stop offset="100%" stopColor="#7000ff" />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>
                  <motion.h1 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.5 }}
                    className="mt-6 text-2xl font-bold tracking-[0.2em] text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-500"
                  >
                    APEX
                  </motion.h1>
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: 120 }}
                    transition={{ delay: 1.8, duration: 1 }}
                    className="h-[1px] bg-gradient-to-r from-transparent via-cyan-500 to-transparent mt-2"
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {isPoweredOn && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute inset-0 flex flex-col"
            >
              {/* Onboarding Overlay */}
          {isOnboarding && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute inset-0 bg-white z-[100] flex flex-col p-8"
            >
              <div className="flex-1 flex flex-col justify-center gap-8">
                <div className="space-y-2">
                  <h1 className="text-3xl font-bold tracking-tight">Welcome to NexusOS</h1>
                  <p className="text-zinc-500">Let's set up your account.</p>
                </div>

                {onboardingStep === 1 && (
                  <motion.div 
                    initial={{ x: 20, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    className="space-y-6"
                  >
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Full Name</label>
                        <input 
                          type="text"
                          value={onboardingData.name}
                          onChange={(e) => setOnboardingData(prev => ({ ...prev, name: e.target.value }))}
                          placeholder="Enter your name"
                          className="w-full bg-zinc-100 rounded-xl py-4 px-4 text-lg outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="p-4 bg-amber-50 rounded-xl border border-amber-100">
                        <p className="text-xs text-amber-700 leading-relaxed">
                          <span className="font-bold">Important:</span> You cannot change your name for 30 days after setting up your account.
                        </p>
                      </div>
                    </div>
                    <button 
                      disabled={!onboardingData.name}
                      onClick={() => setOnboardingStep(2)}
                      className="w-full bg-blue-500 text-white rounded-xl py-4 font-bold shadow-lg shadow-blue-500/30 disabled:opacity-50"
                    >
                      Continue
                    </button>
                  </motion.div>
                )}

                {onboardingStep === 2 && (
                  <motion.div 
                    initial={{ x: 20, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    className="space-y-6"
                  >
                    <div className="space-y-4">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Choose your Apex Number</label>
                      <div className="grid gap-3">
                        {apexOptions.map((num) => (
                          <button
                            key={num}
                            onClick={() => setOnboardingData(prev => ({ ...prev, apexNumber: num }))}
                            className={cn(
                              "w-full py-4 px-6 rounded-xl border-2 text-left transition-all",
                              onboardingData.apexNumber === num 
                                ? "border-blue-500 bg-blue-50" 
                                : "border-zinc-100 hover:border-zinc-200"
                            )}
                          >
                            <p className="text-lg font-mono font-bold">{num}</p>
                            <p className="text-xs text-zinc-500">Apex Account ID</p>
                          </button>
                        ))}
                      </div>
                    </div>
                    <button 
                      disabled={!onboardingData.apexNumber}
                      onClick={handleOnboardingSubmit}
                      className="w-full bg-blue-500 text-white rounded-xl py-4 font-bold shadow-lg shadow-blue-500/30 disabled:opacity-50"
                    >
                      Complete Setup
                    </button>
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}

          {/* Login Overlay */}
          {!user && !isOnboarding && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute inset-0 bg-white z-[90] flex flex-col items-center justify-center p-8 text-center"
            >
              <div className="w-20 h-20 bg-blue-500 rounded-3xl flex items-center justify-center mb-6 shadow-xl shadow-blue-500/20">
                <Smartphone className="text-white" size={40} />
              </div>
              <h1 className="text-2xl font-bold mb-2">Sign in to NexusOS</h1>
              <p className="text-zinc-500 mb-8">Connect your Google account to access your phone, messages, and apps.</p>
              <button 
                onClick={handleLogin}
                className="w-full bg-zinc-900 text-white rounded-xl py-4 font-bold flex items-center justify-center gap-3"
              >
                <Globe size={20} />
                Sign in with Google
              </button>
            </motion.div>
          )}

          <AnimatePresence mode="wait">
            {isLocked && (
              <motion.div 
                key="lockscreen"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ y: '-100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className={cn(
                  "absolute inset-0 z-[100] flex flex-col items-center justify-between py-20 text-white",
                  !lockWallpaper.startsWith('http') && !lockWallpaper.startsWith('data:') ? lockWallpaper : ""
                )}
                style={lockWallpaper.startsWith('http') || lockWallpaper.startsWith('data:') ? { 
                  backgroundImage: `url(${lockWallpaper})`, 
                  backgroundSize: 'cover', 
                  backgroundPosition: 'center' 
                } : {}}
              >
                <div className="flex flex-col items-center gap-2">
                  <Lock size={32} className="mb-4 opacity-80" />
                  <h1 className="text-7xl font-light tracking-tight">
                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                  </h1>
                  <p className="text-lg font-medium opacity-90">
                    {new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
                  </p>
                </div>

                {spotifyTrack && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="w-full max-w-[280px] bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10 flex items-center gap-4"
                  >
                    <img src={spotifyTrack.album.images[0].url} alt="Album" className="w-12 h-12 rounded-lg" referrerPolicy="no-referrer" />
                    <div className="flex-1 overflow-hidden">
                      <h4 className="text-sm font-bold text-white truncate">{spotifyTrack.name}</h4>
                      <p className="text-xs text-white/60 truncate">{spotifyTrack.artists.map((a: any) => a.name).join(', ')}</p>
                    </div>
                    <Pause size={20} className="text-white" fill="white" />
                  </motion.div>
                )}

                <button 
                  onClick={() => {
                    setIsLocked(false);
                    fetchSpotifyData();
                  }}
                  className="flex flex-col items-center gap-4 group"
                >
                  <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center group-active:scale-90 transition-transform">
                    <Unlock size={24} />
                  </div>
                  <span className="text-sm font-medium tracking-widest uppercase opacity-60 animate-bounce">Swipe up to unlock</span>
                </button>
              </motion.div>
            )}

            {activeApp === 'home' && (
              <motion.div 
                key="home"
                initial={{ opacity: 0, scale: 1.1 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className={cn(
                  "h-full px-6 pt-12 grid grid-cols-4 gap-y-8 content-start",
                  !homeWallpaper.startsWith('http') && !homeWallpaper.startsWith('data:') ? homeWallpaper : ""
                )}
                style={homeWallpaper.startsWith('http') || homeWallpaper.startsWith('data:') ? { 
                  backgroundImage: `url(${homeWallpaper})`, 
                  backgroundSize: 'cover', 
                  backgroundPosition: 'center' 
                } : {}}
              >
                <SpotifyWidget 
                  user={spotifyUser} 
                  track={spotifyTrack} 
                  onClick={() => setActiveApp('spotify')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={Search} 
                  label="Search" 
                  color="bg-blue-500" 
                  onClick={() => setActiveApp('search')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={Youtube} 
                  label="YouTube" 
                  color="bg-red-600" 
                  onClick={() => setActiveApp('youtube')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={History} 
                  label="History" 
                  color="bg-indigo-500" 
                  onClick={() => setActiveApp('history')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  label="Photos" 
                  onClick={() => setActiveApp('gallery')} 
                  customIcon={<PhotosIcon />}
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={MessageSquare} 
                  label="Messages" 
                  color="bg-green-500" 
                  onClick={() => setActiveApp('messages')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={Camera} 
                  label="Camera" 
                  color="bg-zinc-700" 
                  onClick={() => setActiveApp('camera')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={Globe} 
                  label="Browser" 
                  color="bg-sky-400" 
                  onClick={() => setActiveApp('browser')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={Settings} 
                  label="Settings" 
                  color="bg-zinc-400" 
                  onClick={() => setActiveApp('settings')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={Music} 
                  label="Spotify" 
                  color="bg-[#1DB954]" 
                  onClick={() => setActiveApp('spotify')} 
                  isDarkMode={isDarkMode}
                />
                <AppIcon 
                  icon={Users} 
                  label="Contacts" 
                  color="bg-orange-500" 
                  onClick={() => setActiveApp('contacts')} 
                  isDarkMode={isDarkMode}
                />
              </motion.div>
            )}

            {activeApp === 'search' && (
              <motion.div 
                key="search"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="absolute inset-0 bg-white z-10 flex flex-col"
              >
                <header className="px-4 py-3 flex items-center gap-3 border-b border-zinc-100">
                  <button onClick={closeApp} className="p-1 -ml-1 text-blue-500 hover:bg-blue-50 rounded-full transition-colors">
                    <ChevronLeft size={24} />
                  </button>
                  <h1 className="text-lg font-semibold flex-1">Google Search</h1>
                </header>

                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                  <form onSubmit={handleSearch} className="relative">
                    <input 
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search anything..."
                      className="w-full bg-zinc-100 border-none rounded-2xl py-3 pl-11 pr-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" size={18} />
                    {isSearching && (
                      <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 text-blue-500 animate-spin" size={18} />
                    )}
                  </form>

                  {error && (
                    <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm">
                      {error}
                    </div>
                  )}

                  {searchResult && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-6"
                    >
                      <div className="prose prose-sm max-w-none text-zinc-800 leading-relaxed">
                        {searchResult.text.split('\n').map((para, i) => (
                          <p key={i} className="mb-3">{para}</p>
                        ))}
                      </div>

                      {searchResult.sources.length > 0 && (
                        <div className="space-y-3">
                          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Sources</h2>
                          <div className="grid gap-2">
                            {searchResult.sources.map((source, i) => (
                              <a 
                                key={i}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between p-3 bg-zinc-50 rounded-xl hover:bg-zinc-100 transition-colors group"
                              >
                                <span className="text-sm font-medium text-zinc-700 truncate mr-2">{source.title}</span>
                                <ExternalLink size={14} className="text-zinc-400 group-hover:text-blue-500" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {!searchResult && !isSearching && !error && (
                    <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
                      <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center">
                        <Globe size={32} className="text-blue-500" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-zinc-900">Search the Web</h3>
                        <p className="text-sm text-zinc-500 max-w-[200px] mx-auto">Ask anything and get real-time results from Google.</p>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeApp === 'camera' && (
              <motion.div 
                key="camera"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black z-10 flex flex-col"
              >
                <div className="flex-1 relative bg-black flex items-center justify-center">
                  {error ? (
                    <div className="p-6 text-center space-y-4">
                      <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto">
                        <Camera size={32} className="text-red-500" />
                      </div>
                      <p className="text-white text-sm font-medium">{error}</p>
                      <button 
                        onClick={startCamera}
                        className="px-4 py-2 bg-white rounded-full text-black text-xs font-bold active:scale-95 transition-transform"
                      >
                        Try Again
                      </button>
                    </div>
                  ) : (
                    <video 
                      ref={videoRef} 
                      autoPlay 
                      playsInline 
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute top-10 left-6">
                    <button onClick={closeApp} className="p-2 bg-black/40 rounded-full text-white">
                      <ChevronLeft size={24} />
                    </button>
                  </div>
                </div>
                <div className="h-40 bg-black flex flex-col items-center justify-center gap-4">
                  <div className="flex items-center gap-8">
                    <button 
                      onClick={() => {
                        setViewingDeleted(false);
                        setActiveApp('gallery');
                      }}
                      className="w-10 h-10 rounded-lg bg-white/20 overflow-hidden"
                    >
                      {gallery.filter(i => !i.isDeleted).length > 0 ? (
                        gallery.filter(i => !i.isDeleted)[0].type === 'photo' ? (
                          <img src={gallery.filter(i => !i.isDeleted)[0].url} alt="Last photo" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-zinc-800">
                            <Video size={20} className="text-white/40" />
                          </div>
                        )
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <ImageIcon size={20} className="text-white/40" />
                        </div>
                      )}
                    </button>
                    
                    <div className="flex items-center gap-6">
                      <button 
                        onClick={takePicture}
                        className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center active:scale-95 transition-transform"
                      >
                        <div className="w-12 h-12 rounded-full bg-white" />
                      </button>

                      <button 
                        onClick={isRecording ? stopRecording : startRecording}
                        className={cn(
                          "w-16 h-16 rounded-full border-4 flex items-center justify-center active:scale-95 transition-transform",
                          isRecording ? "border-red-500" : "border-white/40"
                        )}
                      >
                        <div className={cn(
                          "transition-all duration-300",
                          isRecording ? "w-6 h-6 bg-red-500 rounded-sm" : "w-10 h-10 bg-red-500 rounded-full"
                        )} />
                      </button>
                    </div>

                    <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                      <Camera size={20} className="text-white" />
                    </div>
                  </div>
                  {isRecording && (
                    <div className="flex items-center gap-2 text-red-500 font-mono text-sm animate-pulse">
                      <div className="w-2 h-2 bg-red-500 rounded-full" />
                      REC
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeApp === 'settings' && (
              <motion.div 
                key="settings"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                className={cn(
                  "absolute inset-0 z-10 flex flex-col transition-colors",
                  isDarkMode ? "bg-black" : "bg-[#F2F2F7]"
                )}
              >
                <header className={cn(
                  "px-4 py-3 flex items-center gap-3 border-b transition-colors",
                  isDarkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-zinc-200"
                )}>
                  <button onClick={() => settingsView === 'wallpaper' ? setSettingsView('main') : closeApp()} className="p-1 -ml-1 text-blue-500">
                    <ChevronLeft size={24} />
                  </button>
                  <h1 className={cn("text-lg font-semibold flex-1", isDarkMode ? "text-white" : "text-black")}>
                    {settingsView === 'main' ? 'Settings' : 'Wallpaper'}
                  </h1>
                </header>
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                  {settingsView === 'main' ? (
                    <>
                      {userProfile && (
                        <div className={cn(
                          "rounded-xl overflow-hidden shadow-sm transition-colors",
                          isDarkMode ? "bg-zinc-900" : "bg-white"
                        )}>
                          <div className={cn("p-4 flex items-center gap-3 border-b", isDarkMode ? "border-zinc-800" : "border-zinc-100")}>
                            <div className="w-12 h-12 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-xl">
                              {userProfile.name[0]}
                            </div>
                            <div>
                              <p className={cn("font-semibold", isDarkMode ? "text-white" : "text-black")}>{userProfile.name}</p>
                              <p className="text-xs text-zinc-500">{userProfile.email}</p>
                              <p className="text-[10px] font-mono text-blue-500 mt-0.5">Apex: {userProfile.apexNumber}</p>
                            </div>
                          </div>
                        </div>
                      )}

                      {spotifyUser && (
                        <div className={cn(
                          "rounded-xl overflow-hidden shadow-sm transition-colors",
                          isDarkMode ? "bg-zinc-900" : "bg-white"
                        )}>
                          <div className={cn("p-4 flex items-center gap-3 border-b", isDarkMode ? "border-zinc-800" : "border-zinc-100")}>
                            {spotifyUser.images?.[0]?.url ? (
                              <img src={spotifyUser.images[0].url} alt="Spotify" className="w-12 h-12 rounded-full shadow-sm" referrerPolicy="no-referrer" />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-[#1DB954] flex items-center justify-center text-black">
                                <Music size={24} />
                              </div>
                            )}
                            <div className="flex-1">
                              <p className={cn("font-semibold flex items-center gap-2", isDarkMode ? "text-white" : "text-black")}>
                                {spotifyUser.display_name}
                                <span className="text-[10px] bg-[#1DB954] text-black px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">Spotify</span>
                              </p>
                              <p className="text-xs text-zinc-500">Connected Account</p>
                            </div>
                            <button 
                              onClick={handleSpotifyLogout}
                              className="text-xs text-red-500 font-medium px-3 py-1 bg-red-500/10 rounded-full"
                            >
                              Logout
                            </button>
                          </div>
                        </div>
                      )}

                      <div className={cn(
                        "rounded-xl overflow-hidden shadow-sm transition-colors",
                        isDarkMode ? "bg-zinc-900" : "bg-white"
                      )}>
                        <div className={cn("p-4 flex items-center justify-between border-b", isDarkMode ? "border-zinc-800" : "border-zinc-100")}>
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-blue-500 flex items-center justify-center">
                              <Wifi size={16} className="text-white" />
                            </div>
                            <span className={cn("text-sm", isDarkMode ? "text-white" : "text-black")}>Wi-Fi</span>
                          </div>
                          <button 
                            onClick={toggleWifi}
                            className={cn(
                              "w-10 h-6 rounded-full transition-colors relative",
                              isWifiEnabled ? "bg-green-500" : "bg-zinc-200"
                            )}
                          >
                            <div className={cn(
                              "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                              isWifiEnabled ? "right-1" : "left-1"
                            )} />
                          </button>
                        </div>
                        <button 
                          onClick={() => setSettingsView('wallpaper')}
                          className={cn(
                            "w-full p-4 flex items-center justify-between border-b active:opacity-70 transition-all",
                            isDarkMode ? "border-zinc-800" : "border-zinc-100"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-purple-500 flex items-center justify-center">
                              <ImageIcon size={16} className="text-white" />
                            </div>
                            <span className={cn("text-sm", isDarkMode ? "text-white" : "text-black")}>Wallpaper</span>
                          </div>
                          <ChevronLeft size={16} className="rotate-180 text-zinc-300" />
                        </button>
                        <div className={cn("p-4 flex items-center justify-between border-b", isDarkMode ? "border-zinc-800" : "border-zinc-100")}>
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-zinc-900 flex items-center justify-center">
                              <Moon size={16} className="text-white" />
                            </div>
                            <span className={cn("text-sm", isDarkMode ? "text-white" : "text-black")}>Dark Mode</span>
                          </div>
                          <button 
                            onClick={() => setIsDarkMode(!isDarkMode)}
                            className={cn(
                              "w-10 h-6 rounded-full transition-colors relative",
                              isDarkMode ? "bg-green-500" : "bg-zinc-200"
                            )}
                          >
                            <div className={cn(
                              "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                              isDarkMode ? "right-1" : "left-1"
                            )} />
                          </button>
                        </div>
                        <div className={cn("p-4 flex items-center justify-between border-b", isDarkMode ? "border-zinc-800" : "border-zinc-100")}>
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-orange-500 flex items-center justify-center">
                              <Bell size={16} className="text-white" />
                            </div>
                            <span className={cn("text-sm", isDarkMode ? "text-white" : "text-black")}>Notifications</span>
                          </div>
                          <ChevronLeft size={16} className="rotate-180 text-zinc-300" />
                        </div>
                        <div className="p-4 flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-zinc-500 flex items-center justify-center">
                              <Smartphone size={16} className="text-white" />
                            </div>
                            <span className={cn("text-sm", isDarkMode ? "text-white" : "text-black")}>General</span>
                          </div>
                          <ChevronLeft size={16} className="rotate-180 text-zinc-300" />
                        </div>
                      </div>

                      <div className={cn(
                        "rounded-xl overflow-hidden shadow-sm transition-colors",
                        isDarkMode ? "bg-zinc-900" : "bg-white"
                      )}>
                        <div className={cn("p-4 border-b", isDarkMode ? "border-zinc-800" : "border-zinc-100")}>
                          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-2">Account Policy</p>
                          <p className="text-xs text-zinc-500 leading-relaxed">
                            Name set on: {userProfile ? new Date(userProfile.createdAt).toLocaleDateString() : '---'}<br/>
                            Next change available: {userProfile ? new Date(userProfile.createdAt + 30 * 24 * 60 * 60 * 1000).toLocaleDateString() : '---'}
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-xl overflow-hidden shadow-sm">
                        <button 
                          onClick={clearHistory}
                          className="w-full p-4 flex items-center justify-between text-red-500 active:bg-zinc-50 transition-colors border-b border-zinc-100"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-red-100 flex items-center justify-center">
                              <Trash2 size={16} />
                            </div>
                            <span className="text-sm font-medium">Clear Browsing History</span>
                          </div>
                        </button>
                        <button 
                          onClick={clearGallery}
                          className="w-full p-4 flex items-center justify-between text-red-500 active:bg-zinc-50 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-red-100 flex items-center justify-center">
                              <ImageIcon size={16} />
                            </div>
                            <span className="text-sm font-medium">Clear Photo Gallery</span>
                          </div>
                        </button>
                      </div>

                      <div className="bg-white rounded-xl overflow-hidden shadow-sm">
                        <button 
                          onClick={() => auth.signOut()}
                          className="w-full p-4 flex items-center justify-between text-red-500 active:bg-zinc-50 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-red-100 flex items-center justify-center">
                              <User size={16} />
                            </div>
                            <span className="text-sm font-medium">Sign Out</span>
                          </div>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest px-1">Lock Screen</p>
                        <div className="bg-white rounded-xl p-4 space-y-4">
                          <div className="flex gap-2 overflow-x-auto pb-2">
                            {[
                              'bg-gradient-to-b from-blue-400 to-indigo-600', 
                              'bg-zinc-900', 
                              'bg-red-500', 
                              'bg-green-500', 
                              'bg-purple-500',
                              'bg-gradient-to-br from-orange-400 to-pink-500',
                              'bg-gradient-to-tr from-emerald-400 to-cyan-500'
                            ].map(color => (
                              <button 
                                key={color}
                                onClick={() => setLockWallpaper(color)}
                                className={cn(
                                  "w-12 h-20 rounded-lg shrink-0 border-2 transition-all",
                                  color,
                                  lockWallpaper === color ? "border-blue-500 scale-105" : "border-transparent"
                                )}
                              />
                            ))}
                          </div>
                          <p className="text-xs font-medium text-zinc-500">From Gallery</p>
                          <div className="flex gap-2 overflow-x-auto pb-2">
                            {gallery.filter(item => item.type === 'photo' && !item.isDeleted).map((item) => (
                              <button 
                                key={item.id}
                                onClick={() => setLockWallpaper(item.url)}
                                className={cn(
                                  "w-12 h-20 rounded-lg shrink-0 border-2 transition-all overflow-hidden",
                                  lockWallpaper === item.url ? "border-blue-500 scale-105" : "border-transparent"
                                )}
                              >
                                <img src={item.url} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              </button>
                            ))}
                            {gallery.filter(item => item.type === 'photo' && !item.isDeleted).length === 0 && <p className="text-[10px] text-zinc-400 italic">No photos in gallery</p>}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest px-1">Home Screen</p>
                        <div className="bg-white rounded-xl p-4 space-y-4">
                          <div className="flex gap-2 overflow-x-auto pb-2">
                            {[
                              'bg-white', 
                              'bg-zinc-100', 
                              'bg-zinc-900', 
                              'bg-blue-50', 
                              'bg-purple-50',
                              'bg-gradient-to-br from-blue-100 to-indigo-100',
                              'bg-gradient-to-tr from-rose-100 to-teal-100'
                            ].map(color => (
                              <button 
                                key={color}
                                onClick={() => setHomeWallpaper(color)}
                                className={cn(
                                  "w-12 h-20 rounded-lg shrink-0 border-2 transition-all",
                                  color,
                                  homeWallpaper === color ? "border-blue-500 scale-105" : "border-transparent"
                                )}
                              />
                            ))}
                          </div>
                          <p className="text-xs font-medium text-zinc-500">From Gallery</p>
                          <div className="flex gap-2 overflow-x-auto pb-2">
                            {gallery.filter(item => item.type === 'photo' && !item.isDeleted).map((item) => (
                              <button 
                                key={item.id}
                                onClick={() => setHomeWallpaper(item.url)}
                                className={cn(
                                  "w-12 h-20 rounded-lg shrink-0 border-2 transition-all overflow-hidden",
                                  homeWallpaper === item.url ? "border-blue-500 scale-105" : "border-transparent"
                                )}
                              >
                                <img src={item.url} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              </button>
                            ))}
                            {gallery.filter(item => item.type === 'photo' && !item.isDeleted).length === 0 && <p className="text-[10px] text-zinc-400 italic">No photos in gallery</p>}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeApp === 'youtube' && (
              <motion.div 
                key="youtube"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                className="absolute inset-0 bg-white z-10 flex flex-col"
              >
                <header className="px-4 py-3 flex items-center gap-3 border-b border-zinc-100">
                  <button 
                    onClick={() => selectedVideo ? setSelectedVideo(null) : closeApp()} 
                    className="p-1 -ml-1 text-red-600"
                  >
                    <ChevronLeft size={24} />
                  </button>
                  <div className="flex items-center gap-1">
                    <Youtube size={24} className="text-red-600 fill-red-600" />
                    <span className="font-bold tracking-tighter text-lg">
                      {selectedVideo ? 'Watching' : 'YouTube'}
                    </span>
                  </div>
                </header>
                <div className="flex-1 overflow-y-auto">
                  {selectedVideo ? (
                    <div className="flex flex-col h-full bg-black">
                      <div className="aspect-video w-full bg-zinc-900">
                        <iframe 
                          width="100%" 
                          height="100%" 
                          src={`https://www.youtube.com/embed/${getYoutubeId(selectedVideo.url)}?autoplay=1`}
                          title="YouTube video player" 
                          frameBorder="0" 
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                          allowFullScreen
                        ></iframe>
                      </div>
                      <div className="p-4 bg-white flex-1">
                        <h2 className="text-lg font-bold text-zinc-900 leading-tight">{selectedVideo.title}</h2>
                        <div className="flex items-center gap-3 mt-4 mb-6">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-500 to-orange-500" />
                          <div>
                            <p className="text-sm font-bold text-zinc-900">{selectedVideo.channel}</p>
                            <p className="text-xs text-zinc-500">1.2M subscribers</p>
                          </div>
                          <button className="ml-auto bg-zinc-900 text-white text-xs font-bold px-4 py-2 rounded-full">Subscribe</button>
                        </div>
                        <div className="bg-zinc-50 rounded-xl p-3">
                          <p className="text-xs font-bold text-zinc-900 mb-1">Description</p>
                          <p className="text-xs text-zinc-600 leading-relaxed">{selectedVideo.description}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 space-y-4">
                      <form onSubmit={handleYtSearch} className="relative">
                        <input 
                          type="text"
                          value={ytQuery}
                          onChange={(e) => setYtQuery(e.target.value)}
                          placeholder="Search YouTube..."
                          className="w-full bg-zinc-100 rounded-full py-2 px-4 pl-10 text-sm outline-none focus:ring-2 focus:ring-red-500"
                        />
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                        {isYtSearching && (
                          <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 text-red-600 animate-spin" size={16} />
                        )}
                      </form>

                      <div className="grid gap-6">
                        {(ytResults.length > 0 ? ytResults : ytHomeFeed).length > 0 ? (
                          (ytResults.length > 0 ? ytResults : ytHomeFeed).map((video, i) => (
                            <div 
                              key={i} 
                              onClick={() => setSelectedVideo(video)}
                              className="space-y-2 group cursor-pointer"
                            >
                              <div className="aspect-video bg-zinc-200 rounded-xl relative overflow-hidden flex items-center justify-center">
                                <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition-colors" />
                                <div className="absolute top-2 right-2 bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded font-bold">
                                  {Math.floor(Math.random() * 10) + 2}:{Math.floor(Math.random() * 50) + 10}
                                </div>
                                <Play size={40} className="text-white opacity-80" />
                              </div>
                              <div className="flex gap-3">
                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-500 to-orange-500 shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <h3 className="text-sm font-bold text-zinc-900 line-clamp-2">{video.title}</h3>
                                  <div className="flex items-center gap-1 text-xs text-zinc-500 mt-0.5">
                                    <span>{video.channel}</span>
                                    <span>•</span>
                                    <span>{Math.floor(Math.random() * 900) + 100}K views</span>
                                    <span>•</span>
                                    <span>{Math.floor(Math.random() * 11) + 1} months ago</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))
                        ) : !isYtSearching && (
                          <div className="py-20 text-center space-y-4">
                            <Youtube size={48} className="mx-auto text-zinc-100" />
                            <p className="text-zinc-400 text-sm">No videos found. Try another search!</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeApp === 'gallery' && (
              <motion.div 
                key="gallery"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                className="absolute inset-0 bg-white z-10 flex flex-col"
              >
                <header className="px-4 py-3 flex items-center justify-between border-b border-zinc-100">
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => {
                        if (viewingDeleted) setViewingDeleted(false);
                        else closeApp();
                      }} 
                      className="p-1 -ml-1 text-blue-500"
                    >
                      <ChevronLeft size={24} />
                    </button>
                    <h1 className="text-lg font-semibold">{viewingDeleted ? 'Recently Deleted' : 'Photos'}</h1>
                  </div>
                  {!viewingDeleted && (
                    <button 
                      onClick={() => setViewingDeleted(true)} 
                      className="text-sm text-zinc-500 font-medium flex items-center gap-1"
                    >
                      <Trash2 size={14} />
                      Deleted
                    </button>
                  )}
                </header>
                <div className="flex-1 overflow-y-auto p-1">
                  {gallery.filter(item => item.isDeleted === viewingDeleted).length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center text-zinc-400">
                      {viewingDeleted ? (
                        <>
                          <Trash2 size={48} className="mb-4 opacity-20" />
                          <p>No deleted items</p>
                        </>
                      ) : (
                        <>
                          <ImageIcon size={48} className="mb-4 opacity-20" />
                          <p>No photos yet. Take some with the Camera!</p>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1">
                      {gallery.filter(item => item.isDeleted === viewingDeleted).map((item) => (
                        <div 
                          key={item.id} 
                          onClick={() => setSelectedGalleryItem(item)}
                          className="aspect-square bg-zinc-100 overflow-hidden relative cursor-pointer"
                        >
                          {item.type === 'photo' ? (
                            <img 
                              src={item.url} 
                              alt="Photo" 
                              className="w-full h-full object-cover" 
                              referrerPolicy="no-referrer" 
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = 'https://via.placeholder.com/150?text=Error';
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-zinc-800">
                              <Video size={24} className="text-white/60" />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <AnimatePresence>
                  {selectedGalleryItem && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="absolute inset-0 bg-black z-50 flex flex-col"
                    >
                      <div 
                        className="flex-1 flex items-center justify-center relative"
                        onClick={() => setShowGalleryOptions(!showGalleryOptions)}
                      >
                        {selectedGalleryItem.type === 'photo' ? (
                          <img 
                            src={selectedGalleryItem.url} 
                            alt="Full screen" 
                            className="max-w-full max-h-full object-contain" 
                            referrerPolicy="no-referrer" 
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = 'https://via.placeholder.com/150?text=Error';
                            }}
                          />
                        ) : (
                          <video 
                            src={selectedGalleryItem.url} 
                            controls 
                            autoPlay 
                            className="max-w-full max-h-full"
                          />
                        )}

                        <AnimatePresence>
                          {showGalleryOptions && (
                            <motion.div 
                              initial={{ opacity: 0, y: 20 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: 20 }}
                              className="absolute bottom-10 left-0 right-0 flex flex-col items-center gap-3 px-10"
                            >
                              {viewingDeleted ? (
                                <>
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      permanentlyDeleteItem(selectedGalleryItem.id);
                                    }}
                                    className="w-full bg-red-600 text-white py-3 rounded-xl font-bold"
                                  >
                                    Permanently Delete
                                  </button>
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      restoreItem(selectedGalleryItem.id);
                                    }}
                                    className="w-full bg-white/20 backdrop-blur-md text-white py-3 rounded-xl font-bold"
                                  >
                                    Restore
                                  </button>
                                </>
                              ) : (
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteItem(selectedGalleryItem.id);
                                  }}
                                  className="w-full bg-red-600 text-white py-3 rounded-xl font-bold"
                                >
                                  Delete
                                </button>
                              )}
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedGalleryItem(null);
                                  setShowGalleryOptions(false);
                                }}
                                className="w-full bg-white/20 backdrop-blur-md text-white py-3 rounded-xl font-bold"
                              >
                                Back
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}

            {activeApp === 'history' && (
              <motion.div 
                key="history"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                className="absolute inset-0 bg-white z-10 flex flex-col"
              >
                <header className="px-4 py-3 flex items-center justify-between border-b border-zinc-100">
                  <div className="flex items-center gap-3">
                    <button onClick={closeApp} className="p-1 -ml-1 text-indigo-500">
                      <ChevronLeft size={24} />
                    </button>
                    <h1 className="text-lg font-semibold">History</h1>
                  </div>
                  <button onClick={clearHistory} className="text-sm text-red-500 font-medium">Clear</button>
                </header>
                <div className="flex-1 overflow-y-auto">
                  {history.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center text-zinc-400">
                      <History size={48} className="mb-4 opacity-20" />
                      <p>No browsing history yet</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-50">
                      {history.map(item => (
                        <div key={item.id} className="p-4 flex items-center gap-4 hover:bg-zinc-50 transition-colors">
                          <div className={cn(
                            "p-2 rounded-lg",
                            item.type === 'search' ? "bg-blue-50 text-blue-500" : "bg-red-50 text-red-500"
                          )}>
                            {item.type === 'search' ? <Search size={18} /> : <Youtube size={18} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-zinc-900 truncate">{item.query}</p>
                            <p className="text-xs text-zinc-400">
                              {new Date(item.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeApp === 'spotify' && (
              <motion.div 
                key="spotify"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                className="absolute inset-0 bg-[#121212] z-10 flex flex-col text-white"
              >
                <header className="px-4 py-3 flex items-center justify-between border-b border-white/10">
                  <div className="flex items-center gap-3">
                    <button onClick={closeApp} className="p-1 -ml-1 text-[#1DB954]">
                      <ChevronLeft size={24} />
                    </button>
                    <div className="flex items-center gap-2">
                      <Music size={24} className="text-[#1DB954]" />
                      <span className="font-bold text-lg">Spotify</span>
                    </div>
                  </div>
                  {spotifyUser && (
                    <button onClick={handleSpotifyLogout} className="text-xs text-zinc-400 hover:text-white">Logout</button>
                  )}
                </header>

                <div className="flex-1 overflow-y-auto p-4">
                  {spotifyError && (
                    <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-sm flex items-center gap-3">
                      <AlertCircle size={20} />
                      <p>{spotifyError}</p>
                    </div>
                  )}
                  {!spotifyUser ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
                      <div className="w-24 h-24 bg-[#1DB954] rounded-full flex items-center justify-center shadow-[0_0_30px_rgba(29,185,84,0.3)]">
                        <Music size={48} className="text-black" />
                      </div>
                      <div className="space-y-2">
                        <h2 className="text-2xl font-bold">Music for everyone.</h2>
                        <p className="text-zinc-400 text-sm max-w-[250px] mx-auto">Connect your Spotify account to listen to your playlists.</p>
                      </div>
                      <button 
                        onClick={handleSpotifyConnect}
                        className="bg-[#1DB954] text-black font-bold py-3 px-8 rounded-full hover:scale-105 transition-transform active:scale-95"
                      >
                        CONNECT SPOTIFY
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-8">
                      <div className="flex items-center gap-4">
                        {spotifyUser.images?.[0]?.url ? (
                          <img src={spotifyUser.images[0].url} alt="Profile" className="w-16 h-16 rounded-full shadow-lg" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-16 h-16 rounded-full bg-zinc-800 flex items-center justify-center">
                            <User size={32} className="text-zinc-500" />
                          </div>
                        )}
                        <div>
                          <p className="text-xs text-zinc-400 uppercase font-bold tracking-wider">Welcome back,</p>
                          <h2 className="text-xl font-bold">{spotifyUser.display_name}</h2>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <h3 className="text-lg font-bold">Your Playlists</h3>
                        {isSpotifyLoading ? (
                          <div className="flex justify-center py-10">
                            <Loader2 className="animate-spin text-[#1DB954]" size={32} />
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-4">
                            {spotifyPlaylists.map((playlist: any) => (
                              <div key={playlist.id} className="bg-zinc-900/50 p-3 rounded-xl hover:bg-zinc-800 transition-colors group cursor-pointer">
                                <div className="aspect-square bg-zinc-800 rounded-lg mb-3 overflow-hidden relative">
                                  {playlist.images?.[0]?.url && (
                                    <img src={playlist.images[0].url} alt={playlist.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                  )}
                                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <PlayCircle size={40} className="text-[#1DB954]" />
                                  </div>
                                </div>
                                <h4 className="text-sm font-bold truncate">{playlist.name}</h4>
                                <p className="text-[10px] text-zinc-500 truncate">{playlist.tracks.total} tracks</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Now Playing Section */}
                      <div className="bg-gradient-to-r from-zinc-900 to-zinc-800 p-4 rounded-2xl border border-white/5 shadow-2xl">
                        <div className="flex items-center gap-4">
                          {spotifyTrack ? (
                            <>
                              <img src={spotifyTrack.album.images[0].url} alt={spotifyTrack.name} className="w-12 h-12 rounded-lg shadow-lg" referrerPolicy="no-referrer" />
                              <div className="flex-1 overflow-hidden">
                                <h4 className="text-sm font-bold truncate">{spotifyTrack.name}</h4>
                                <p className="text-xs text-zinc-400 truncate">{spotifyTrack.artists.map((a: any) => a.name).join(', ')}</p>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="w-12 h-12 bg-zinc-700 rounded-lg flex items-center justify-center">
                                <Music size={20} className="text-zinc-500" />
                              </div>
                              <div className="flex-1">
                                <h4 className="text-sm font-bold text-zinc-400">Not Playing</h4>
                                <p className="text-xs text-zinc-500">Open Spotify to start listening</p>
                              </div>
                            </>
                          )}
                          <div className="flex items-center gap-3">
                            <SkipBack size={18} className="text-zinc-500" />
                            <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center text-black">
                              {spotifyTrack ? <Pause size={20} fill="black" /> : <Play size={20} fill="black" className="ml-0.5" />}
                            </div>
                            <SkipForward size={18} className="text-zinc-500" />
                          </div>
                        </div>
                        <div className="mt-4 h-1 bg-zinc-800 rounded-full overflow-hidden">
                          <div className="h-full w-1/3 bg-[#1DB954] animate-pulse" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeApp === 'messages' && (
              <motion.div 
                key="messages"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                className="absolute inset-0 bg-white z-10 flex flex-col"
              >
                <header className="px-4 py-3 flex items-center justify-between border-b border-zinc-100">
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => selectedConversation ? setSelectedConversation(null) : closeApp()} 
                      className="p-1 -ml-1 text-blue-500"
                    >
                      <ChevronLeft size={24} />
                    </button>
                    <h1 className="text-lg font-bold">
                      {selectedConversation ? selectedConversation.name : 'Messages'}
                    </h1>
                  </div>
                  {selectedConversation ? (
                    selectedConversation.photoURL ? (
                      <img 
                        src={selectedConversation.photoURL} 
                        alt={selectedConversation.name} 
                        className="w-8 h-8 rounded-full object-cover shadow-sm" 
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-xs">
                        {selectedConversation.name[0]}
                      </div>
                    )
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs">
                      {userProfile?.name[0]}
                    </div>
                  )}
                </header>
                
                <div className="flex-1 flex flex-col overflow-hidden">
                  {!selectedConversation ? (
                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                      <div className="mb-4">
                        <h2 className="text-xs font-bold text-zinc-400 uppercase tracking-widest px-2">Contacts</h2>
                      </div>
                      {contacts.length === 0 ? (
                        <div className="py-10 text-center space-y-3">
                          <Users size={40} className="mx-auto text-zinc-200" />
                          <p className="text-sm text-zinc-400">No contacts found.<br/>Add some in the Contacts app!</p>
                        </div>
                      ) : (
                        contacts.map((contact) => (
                          <button
                            key={contact.id}
                            onClick={() => setSelectedConversation(contact)}
                            className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-zinc-50 active:scale-[0.98] transition-all text-left group"
                          >
                            {contact.photoURL ? (
                              <img 
                                src={contact.photoURL} 
                                alt={contact.name} 
                                className="w-12 h-12 rounded-full object-cover shadow-sm" 
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-zinc-100 to-zinc-200 flex items-center justify-center text-zinc-600 font-bold text-lg group-hover:from-blue-50 group-hover:to-blue-100 group-hover:text-blue-600 transition-colors">
                                {contact.name[0]}
                              </div>
                            )}
                            <div className="flex-1 border-b border-zinc-50 pb-3 group-last:border-none">
                              <h3 className="font-bold text-zinc-900">{contact.name}</h3>
                              <p className="text-xs text-zinc-500 font-mono">{contact.apexNumber}</p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 overflow-y-auto p-4 space-y-4 flex flex-col">
                        {messages
                          .filter(msg => 
                            (msg.senderId === userProfile?.apexNumber && msg.receiverId === selectedConversation.apexNumber) ||
                            (msg.senderId === selectedConversation.apexNumber && msg.receiverId === userProfile?.apexNumber)
                          )
                          .map((msg) => {
                            const isMe = msg.senderId === userProfile?.apexNumber;
                            return (
                              <div key={msg.id} className={cn("flex flex-col gap-1", isMe ? "items-end" : "items-start")}>
                                <div className={cn(
                                  "rounded-2xl p-3 max-w-[80%] shadow-sm",
                                  isMe ? "bg-blue-500 text-white rounded-tr-none" : "bg-zinc-100 text-zinc-800 rounded-tl-none"
                                )}>
                                  <p className="text-sm">{msg.text}</p>
                                </div>
                                <span className="text-[9px] text-zinc-400 px-1">
                                  {msg.timestamp?.toDate ? msg.timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                                </span>
                              </div>
                            );
                          })}
                        {messages.filter(msg => 
                          (msg.senderId === userProfile?.apexNumber && msg.receiverId === selectedConversation.apexNumber) ||
                          (msg.senderId === selectedConversation.apexNumber && msg.receiverId === userProfile?.apexNumber)
                        ).length === 0 && (
                          <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 gap-4 opacity-50">
                            <MessageSquare size={48} className="opacity-20" />
                            <p className="text-sm">No messages with {selectedConversation.name} yet.</p>
                          </div>
                        )}
                      </div>

                      <div className="p-4 border-t border-zinc-100 bg-white">
                        <form 
                          onSubmit={(e) => {
                            e.preventDefault();
                            const form = e.target as HTMLFormElement;
                            const textInput = form.elements.namedItem('text') as HTMLInputElement;
                            const text = textInput.value;
                            if (text && selectedConversation) {
                              sendMessage(selectedConversation.apexNumber, text);
                              form.reset();
                              setIsKeyboardVisible(false);
                            }
                          }}
                          className="flex gap-2"
                        >
                          <input 
                            name="text"
                            type="text"
                            placeholder="Type a message..."
                            className="flex-1 bg-zinc-100 rounded-full py-2.5 px-4 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                            required
                            autoComplete="off"
                            onFocus={(e) => {
                              const input = e.target as HTMLInputElement;
                              setKeyboardTarget({ 
                                value: input.value, 
                                setValue: (v) => { input.value = v; } 
                              });
                              setIsKeyboardVisible(true);
                            }}
                          />
                          <button 
                            type="submit"
                            className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-blue-500/20 active:scale-90 transition-transform"
                          >
                            <Play size={16} className="rotate-0 ml-0.5" />
                          </button>
                        </form>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            )}

            <AnimatePresence>
              {isKeyboardVisible && (
                <Keyboard 
                  onClose={() => setIsKeyboardVisible(false)}
                  onKeyPress={(key) => {
                    if (!keyboardTarget) return;
                    if (key === 'backspace') {
                      keyboardTarget.setValue(keyboardTarget.value.slice(0, -1));
                    } else if (key === 'space') {
                      keyboardTarget.setValue(keyboardTarget.value + ' ');
                    } else if (key === 'return') {
                      setIsKeyboardVisible(false);
                    } else if (key === 'shift' || key === '123') {
                      // Ignore for now
                    } else {
                      keyboardTarget.setValue(keyboardTarget.value + key);
                    }
                  }}
                />
              )}
            </AnimatePresence>

            {activeApp === 'contacts' && (
              <motion.div 
                key="contacts"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="absolute inset-0 bg-white z-10 flex flex-col"
              >
                <header className="px-4 py-3 flex items-center justify-between border-b border-zinc-100 bg-white/80 backdrop-blur-md sticky top-0 z-20">
                  <div className="flex items-center gap-3">
                    <button onClick={closeApp} className="p-1 -ml-1 text-blue-500">
                      <ChevronLeft size={24} />
                    </button>
                    <h1 className="text-lg font-bold">Contacts</h1>
                  </div>
                  <button 
                    onClick={() => setIsAddingContact(true)}
                    className="p-2 bg-blue-500 text-white rounded-full shadow-lg shadow-blue-500/20 active:scale-90 transition-transform"
                  >
                    <Plus size={20} />
                  </button>
                </header>

                <div className="flex-1 overflow-y-auto bg-zinc-50/50">
                  <div className="p-4">
                    <div className="relative mb-6">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                      <input 
                        type="text"
                        placeholder="Search contacts..."
                        value={contactSearch}
                        onChange={(e) => setContactSearch(e.target.value)}
                        className="w-full bg-white border border-zinc-200 rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
                      />
                    </div>

                    <div className="space-y-1">
                      {contacts
                        .filter(c => c.name.toLowerCase().includes(contactSearch.toLowerCase()) || c.apexNumber.includes(contactSearch))
                        .map((contact) => (
                          <button 
                            key={contact.id}
                            onClick={() => setSelectedContact(contact)}
                            className="w-full flex items-center gap-3 p-3 bg-white rounded-xl border border-zinc-100 hover:border-blue-200 transition-colors active:scale-[0.98]"
                          >
                            {contact.photoURL ? (
                              <img 
                                src={contact.photoURL} 
                                alt={contact.name} 
                                className="w-10 h-10 rounded-full object-cover shadow-sm" 
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow-sm">
                                {contact.name[0].toUpperCase()}
                              </div>
                            )}
                            <div className="flex-1 text-left">
                              <h3 className="font-semibold text-zinc-900 text-sm">{contact.name}</h3>
                              <p className="text-xs text-zinc-500">{contact.apexNumber}</p>
                            </div>
                          </button>
                        ))}
                      {contacts.length === 0 && (
                        <div className="py-20 text-center space-y-4">
                          <div className="w-16 h-16 bg-zinc-100 rounded-full flex items-center justify-center mx-auto">
                            <Users size={32} className="text-zinc-300" />
                          </div>
                          <p className="text-sm text-zinc-400">No contacts yet</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Add/Edit Contact Modal */}
                <AnimatePresence>
                  {(isAddingContact || editingContact) && (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 bg-black/60 backdrop-blur-sm z-30 flex items-end sm:items-center justify-center p-4"
                    >
                      <motion.div 
                        initial={{ y: 100, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 100, opacity: 0 }}
                        className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl"
                      >
                        <div className="p-6 space-y-6">
                          <div className="flex items-center justify-between">
                            <h2 className="text-xl font-bold">{editingContact ? 'Edit Contact' : 'New Contact'}</h2>
                            <button 
                              onClick={() => {
                                setIsAddingContact(false);
                                setEditingContact(null);
                              }}
                              className="p-2 hover:bg-zinc-100 rounded-full transition-colors"
                            >
                              <X size={20} />
                            </button>
                          </div>

                          <form 
                            onSubmit={(e) => {
                              e.preventDefault();
                              const form = e.target as HTMLFormElement;
                              const data = {
                                name: (form.elements.namedItem('name') as HTMLInputElement).value,
                                apexNumber: (form.elements.namedItem('apexNumber') as HTMLInputElement).value,
                                email: (form.elements.namedItem('email') as HTMLInputElement).value,
                                photoURL: (form.elements.namedItem('photoURL') as HTMLInputElement).value,
                                notes: (form.elements.namedItem('notes') as HTMLTextAreaElement).value,
                              };
                              if (editingContact) {
                                updateContact(editingContact.id, data);
                              } else {
                                addContact(data);
                              }
                            }}
                            className="space-y-4"
                          >
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 ml-1">Full Name</label>
                              <input 
                                name="name"
                                defaultValue={editingContact?.name}
                                placeholder="John Doe"
                                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-blue-500/20"
                                required
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 ml-1">Apex Number</label>
                              <input 
                                name="apexNumber"
                                defaultValue={editingContact?.apexNumber}
                                placeholder="11-digit number"
                                pattern="[0-9]{11}"
                                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-blue-500/20"
                                required
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 ml-1">Email (Optional)</label>
                              <input 
                                name="email"
                                type="email"
                                defaultValue={editingContact?.email}
                                placeholder="john@example.com"
                                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-blue-500/20"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 ml-1">Profile Picture URL</label>
                              <input 
                                name="photoURL"
                                type="url"
                                defaultValue={editingContact?.photoURL}
                                placeholder="https://example.com/photo.jpg"
                                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-blue-500/20"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 ml-1">Notes</label>
                              <textarea 
                                name="notes"
                                defaultValue={editingContact?.notes}
                                placeholder="Add some notes..."
                                rows={3}
                                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-3 px-4 text-sm outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                              />
                            </div>
                            <button 
                              type="submit"
                              className="w-full bg-blue-500 text-white py-4 rounded-2xl font-bold shadow-lg shadow-blue-500/20 active:scale-[0.98] transition-transform"
                            >
                              {editingContact ? 'Save Changes' : 'Create Contact'}
                            </button>
                          </form>
                        </div>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Contact Details Modal */}
                <AnimatePresence>
                  {selectedContact && (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 bg-black/60 backdrop-blur-sm z-30 flex items-end sm:items-center justify-center p-4"
                    >
                      <motion.div 
                        initial={{ y: 100, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 100, opacity: 0 }}
                        className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl"
                      >
                        <div className="p-8 text-center space-y-6">
                          <div className="relative inline-block">
                            {selectedContact.photoURL ? (
                              <img 
                                src={selectedContact.photoURL} 
                                alt={selectedContact.name} 
                                className="w-24 h-24 rounded-full object-cover shadow-xl mx-auto border-4 border-white" 
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-3xl font-bold shadow-xl mx-auto">
                                {selectedContact.name[0].toUpperCase()}
                              </div>
                            )}
                            <button 
                              onClick={() => {
                                setEditingContact(selectedContact);
                                setSelectedContact(null);
                              }}
                              className="absolute -bottom-1 -right-1 p-2 bg-white rounded-full shadow-lg border border-zinc-100 text-zinc-600 hover:text-blue-500 transition-colors"
                            >
                              <Edit2 size={16} />
                            </button>
                          </div>

                          <div>
                            <h2 className="text-2xl font-bold text-zinc-900">{selectedContact.name}</h2>
                            <p className="text-zinc-500 font-medium">{selectedContact.apexNumber}</p>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <button 
                              onClick={() => {
                                setSelectedConversation(selectedContact);
                                setActiveApp('messages');
                                setSelectedContact(null);
                              }}
                              className="flex flex-col items-center gap-2 p-4 bg-blue-50 rounded-2xl text-blue-600 hover:bg-blue-100 transition-colors"
                            >
                              <MessageSquare size={20} />
                              <span className="text-[10px] font-bold uppercase tracking-wider">Message</span>
                            </button>
                            <button 
                              className="flex flex-col items-center gap-2 p-4 bg-green-50 rounded-2xl text-green-600 hover:bg-green-100 transition-colors opacity-50 cursor-not-allowed"
                            >
                              <Phone size={20} />
                              <span className="text-[10px] font-bold uppercase tracking-wider">Call</span>
                            </button>
                          </div>

                          <div className="space-y-4 text-left">
                            {selectedContact.email && (
                              <div className="flex items-center gap-3 p-3 bg-zinc-50 rounded-xl">
                                <Mail size={16} className="text-zinc-400" />
                                <span className="text-sm text-zinc-600">{selectedContact.email}</span>
                              </div>
                            )}
                            {selectedContact.notes && (
                              <div className="p-3 bg-zinc-50 rounded-xl">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">Notes</p>
                                <p className="text-sm text-zinc-600">{selectedContact.notes}</p>
                              </div>
                            )}
                          </div>

                          <div className="flex gap-3 pt-4">
                            <button 
                              onClick={() => deleteContact(selectedContact.id)}
                              className="flex-1 py-3 text-red-500 font-bold text-sm hover:bg-red-50 rounded-xl transition-colors"
                            >
                              Delete Contact
                            </button>
                            <button 
                              onClick={() => setSelectedContact(null)}
                              className="flex-1 py-3 bg-zinc-100 text-zinc-600 font-bold text-sm rounded-xl hover:bg-zinc-200 transition-colors"
                            >
                              Close
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}

            {activeApp === 'browser' && (
              <motion.div 
                key="browser"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-white z-10 flex flex-col items-center justify-center p-8 text-center"
              >
                <div className="w-20 h-20 bg-zinc-100 rounded-3xl flex items-center justify-center mb-4">
                  <Globe size={40} className="text-zinc-400" />
                </div>
                <h2 className="text-xl font-bold text-zinc-900 capitalize">Browser</h2>
                <p className="text-zinc-500 mt-2">This app is currently under development. Check back later!</p>
                <button 
                  onClick={closeApp}
                  className="mt-8 px-6 py-2 bg-blue-500 text-white rounded-full font-semibold hover:bg-blue-600 transition-colors"
                >
                  Go Home
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </main>

        {/* Home Indicator */}
        <div className="h-12 flex items-center justify-center">
          <button 
            onClick={closeApp}
            className={cn(
              "w-32 h-1.5 rounded-full transition-colors",
              isDarkMode ? "bg-white/20 hover:bg-white/40" : "bg-black/20 hover:bg-black/40"
            )}
          />
        </div>
      </div>
    </div>
  );
}
