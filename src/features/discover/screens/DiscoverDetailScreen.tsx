/* ──────────────────────────────────────────────────────────────────────
   DiscoverDetailScreen.tsx · Public reader view of an Article
   – Renders every segment type (title, text, photo, video, poll, list,
     gallery, product links)
   – Optimised product-link segment: single batched query, skeletons,
     graceful error / empty handling
────────────────────────────────────────────────────────────────────── */

import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  SafeAreaView,
  FlatList,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Animated,
  Easing,
  ScrollView,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { VideoView, useVideoPlayer } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';

import firestore, { FirebaseFirestoreTypes } from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';
import crashlytics from '@react-native-firebase/crashlytics';
import { toDate } from '../../../features/admin/utils/firebaseHelpers';
import { ReportFlag } from '../../../common/components/ReportFlag';
import {
  APP_COLORS,
  TYPOGRAPHY,
  LAYOUT_CONSTANTS,
} from '../../../features/admin/constants/appTheme';
import type { ArticleSegment } from '../../../features/admin/types/articleTypes';
import ProductCard from '../../home/components/ProductCard';                           /* NEW */
import CustomModal from '../../../common/components/CustomModal';
import { useAuth } from '../../../auth/context/AuthContext';

const SCREEN_WIDTH       = Dimensions.get('window').width;
const COVER_HEIGHT       = SCREEN_WIDTH * 1.3;
const IMAGE_ASPECT_RATIO = 16 / 9;
const GALLERY_ITEM_SIZE  = SCREEN_WIDTH * 0.95;

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList);

type RootStackParamList = {
  DiscoverDetail: { article: { id: string; createdAt: number } };
  ProductDetails: { product: any };
};
type NavProp       = NativeStackNavigationProp<RootStackParamList, 'DiscoverDetail'>;
type RoutePropType = RouteProp<RootStackParamList, 'DiscoverDetail'>;

/** Split an array into ≤10-ID chunks for Firestore `in` queries */
const chunk = <T,>(arr: T[], size = 10) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  );

/* For typed Article where createdAt is always JS Date */
interface LoadedArticle {
  id: string;
  title: string;
  coverImageUri: string;
  createdAt: Date;
  category?: string;
  segments: ArticleSegment[];
}

export default function DiscoverDetailScreen() {
  const navigation = useNavigation<NavProp>();
  const route      = useRoute<RoutePropType>();
  const { logout } = useAuth();
  const { id, createdAt: createdMs } = route.params.article;

  /* ── article fetch ─────────────────────────────────────────────── */
  const [article, setArticle] = useState<LoadedArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const snap = await firestore().collection('articles').doc(id).get();
        if (!snap.exists) throw new Error('Article not found');
        const d = snap.data() as any;
        const dateField = d.createdAt as FirebaseFirestoreTypes.Timestamp | Date | undefined;
        const dt = toDate(dateField);
        const fetched: LoadedArticle = {
          id: snap.id,
          title: d.title,
          coverImageUri: d.coverImageUri,
          createdAt: dt,

          category: d.category,
          segments: Array.isArray(d.segments) ? d.segments : [],
        };
        mounted && setArticle(fetched);
      } catch (e: any) {
        mounted && setError(e.message);
      } finally {
        mounted && setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [id]);

  /* ── helper: display date string ───────────────────────────────── */
  const displayDate = useMemo(() => {
    const date = article ? article.createdAt : new Date(createdMs);
    return date.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [article, createdMs]);

  /* ── early returns (loading / error) ───────────────────────────── */
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ActivityIndicator size="large" color={APP_COLORS.text} style={styles.loadingIndicator} />
      </SafeAreaView>
    );
  }
  if (error || !article) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error || 'Unknown error'}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => { setLoading(true); setError(null); }}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  /* ──────────────────────────────────────────────────────────────
     Segment renderers (React.memo for perf)
  ─────────────────────────────────────────────────────────────── */

  /* 1. Title */
  const TitleSegment = React.memo(({ segment }: { segment: ArticleSegment }) => (
    <View style={[styles.segmentWrapper, styles.titleWrapper]}>
      <Text style={styles.titleText}>{segment.title || 'Untitled'}</Text>
    </View>
  ));

  /* 2. Text */
  const TextSegment = React.memo(({ segment }: { segment: ArticleSegment }) => (
    <View style={styles.segmentWrapper}>
      <Text style={styles.bodyText}>{segment.content}</Text>
    </View>
  ));

  /* 3. Photo */
  const PhotoSegment = React.memo(({ segment }: { segment: ArticleSegment }) => (
    <View style={[styles.segmentWrapper, styles.fullWidthSegment]}>
      {segment.imageUri
        ? <Image source={{ uri: segment.imageUri as string }} style={styles.segmentImage} contentFit="cover" />
        : <View style={styles.placeholderImage}><Text style={styles.placeholderText}>No Image Available</Text></View>}
      {segment.caption && <Text style={styles.captionText}>{segment.caption}</Text>}
    </View>
  ));

  /* 4. Video */
  const VideoSegment = React.memo(({ segment }: { segment: ArticleSegment }) => {
    const player = useVideoPlayer(segment.videoUri ?? '', p => { p.loop = false; });
    return (
      <View style={[styles.segmentWrapper, styles.fullWidthSegment]}>
        {segment.videoUri
          ? <VideoView style={styles.segmentVideo} player={player} allowsFullscreen allowsPictureInPicture />
          : <View style={styles.placeholderImage}><Text style={styles.placeholderText}>No Video Available</Text></View>}
        {segment.caption && <Text style={styles.captionText}>{segment.caption}</Text>}
      </View>
    );
  });

  /* 5. Poll helpers -------------------------------------------------- */
  const PollOption: React.FC<{
    label: string; fraction: number; isSelected: boolean; isVoted: boolean; onPress: () => void;
  }> = React.memo(({ label, fraction, isSelected, isVoted, onPress }) => {
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const widthAnim = useRef(new Animated.Value(0)).current;
    useEffect(() => {
      Animated.timing(widthAnim, {
        toValue: fraction,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    }, [fraction]);
    const barWidth = widthAnim.interpolate({
      inputRange:      [0,    1],
      outputRange:     ['0%','113%'],
      extrapolateLeft:  'clamp',   // ← clamp at 0%
      extrapolateRight: 'clamp',   // ← clamp at 100%
    });
    const handlePressIn  = () => { Animated.spring(scaleAnim,{toValue:0.97,tension:150,friction:5,useNativeDriver:true}).start(); Haptics.selectionAsync(); };
    const handlePressOut = () => { Animated.spring(scaleAnim,{toValue:1,tension:150,friction:5,useNativeDriver:true}).start(); };
    return (
      <Animated.View style={{ transform:[{ scale: scaleAnim }] }}>
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.pollOptionBox, (isSelected||isVoted)&&styles.pollOptionBoxSelected]}
          onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={onPress}
        >
          <Animated.View style={[styles.pollProgressBar, { width: barWidth }]} />
          <View style={styles.pollOptionContent}>
            <Text style={styles.pollOptionBoxText}>{label}</Text>
            {(isSelected||isVoted) && <Ionicons name="checkmark-circle" size={24} color={APP_COLORS.text} style={{ marginLeft: 8 }} />}
            {fraction > 0 && <Text style={styles.pollOptionPercentageText}>{Math.round(fraction * 100)}%</Text>}
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  });

  const VoteButton: React.FC<{ onPress: ()=>void; label:string }> = React.memo(({ onPress, label }) => {
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const handlePressIn  = () => { Animated.spring(scaleAnim,{toValue:0.95,friction:5,useNativeDriver:true}).start(); Haptics.selectionAsync(); };
    const handlePressOut = () => { Animated.spring(scaleAnim,{toValue:1,friction:5,useNativeDriver:true}).start(); };
    return (
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <TouchableOpacity
          style={styles.voteButton}
          activeOpacity={1}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={onPress}
        >
          <Text style={styles.voteButtonText}>{label}</Text>
        </TouchableOpacity>
      </Animated.View>
    );
  });

  /* 6. Poll segment -------------------------------------------------- */
  const PollSegment: React.FC<{ segment:ArticleSegment; articleId:string }> = React.memo(
    ({ articleId, segment }) => {
      const options = segment.pollOptions||[];
      if (!segment.pollQuestion || !options.length) return null;
      const isGuest = auth().currentUser?.isAnonymous ?? false;

      const [counts,setCounts] = useState<number[]>(options.map(()=>0));
      const [total, setTotal ] = useState(0);
      const [userVote,setUserVote] = useState<string|null>(null);
      const [selected,setSelected] = useState<string|null>(null);
      const [modalVisible, setModalVisible] = useState(false);
      

      /* realtime tally */
      useEffect(() => {
        const ref = firestore().collection('articles').doc(articleId).collection('pollVotes');
        const unsub = ref.where('pollSegmentId','==',segment.id).onSnapshot(snap => {
          const tally:Record<string,number> = {};
          snap.forEach(d => { const o=(d.data() as any).option as string; tally[o]=(tally[o]||0)+1; });
          const newCounts = options.map(o=>tally[o]||0);
          const newTotal  = newCounts.reduce((a,b)=>a+b,0);
          setCounts(newCounts); setTotal(newTotal);

          const me = auth().currentUser?.uid;
          const myDoc = snap.docs.find(d=>d.id===me);
          setUserVote(myDoc ? ((myDoc.data() as any).option as string) : null);
        });
        return () => unsub();
      }, [articleId, segment.id, options]);

      const handleVote = async () => {
        if (isGuest) {
          setModalVisible(true);
          return;
        }
        if (!selected) return;

        if (selected === userVote) { Haptics.selectionAsync(); return; }

        /* optimistic UI */
        setCounts(prev => {
          const u=[...prev];
          const ni=options.indexOf(selected);
          if (ni>=0) u[ni]++;
          if (userVote) {
            const oi=options.indexOf(userVote);
            if (oi>=0) u[oi]=Math.max(u[oi]-1,0);
          }
          return u;
        });
        setTotal(t => t + (userVote ? 0 : 1));
        setUserVote(selected);

        /* write */
        try {
          await firestore()
            .collection('articles')
            .doc(articleId)
            .collection('pollVotes')
            .doc(auth().currentUser!.uid)
            .set({ option:selected, pollSegmentId:segment.id });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (err) {
          crashlytics().recordError(err as Error);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
      };

      const fractions = useMemo(
        () => counts.map(c => total>0 ? c/total : 0),
        [counts,total]
      );

      return (
        <>
          <View style={styles.segmentWrapper}>
            <View style={styles.pollHeaderRow}>
              <View style={styles.pollLabelChip}><Text style={styles.pollLabelChipText}>Poll</Text></View>
              <Text style={styles.pollVotesText}>{total} {total===1?'vote':'votes'}</Text>
            </View>
            <Text style={styles.pollQuestion}>{segment.pollQuestion}</Text>
            {options.map((o,i)=>
              <PollOption
                key={o}
                label={o}
                fraction={fractions[i]}
                isSelected={selected===o}
                isVoted={userVote===o}
                onPress={()=>setSelected(o)}
              />
            )}
             <VoteButton
             label={
               userVote
                 ? 'Change Vote'
                 : (isGuest ? 'Login to vote' : 'Vote')
             }
             onPress={handleVote}
           />
          </View>
          {modalVisible && (
            <CustomModal
              visible={modalVisible}
              title="Account Required"
              message="To vote in polls, you must log in or create an account."
              showCancel
              cancelText="Cancel"
              onClose={() => setModalVisible(false)}
              confirmText="Login"
              onConfirm={async () => {
                setModalVisible(false);
                await logout();
              }}
              type="info"
            />
          )}
        </>
      );
    }
  );

  /* 7. List segment -------------------------------------------------- */
  const ListSegment: React.FC<{ segment:ArticleSegment }> = React.memo(({ segment }) => {
    const items = segment.listItems||[];
    if(!items.length) return null;
    return (
      <View style={styles.segmentWrapper}>
        {items.map((it,idx)=>
          <View key={it.id||idx} style={styles.listItemContainer}>
            <View style={styles.listNumberContainer}>
              <Text style={styles.listNumberText}>{idx+1}</Text>
            </View>
            <View style={styles.listContent}>
              <Text style={styles.listLineText}>
                {it.topic && <Text style={styles.listTopicText}>{it.topic} </Text>}
                <Text style={styles.listBodyText}>{it.text}</Text>
              </Text>
            </View>
          </View>
        )}
      </View>
    );
  });

  /* 8. Gallery segment ---------------------------------------------- */
  const GallerySegment: React.FC<{ segment:ArticleSegment }> = React.memo(({ segment }) => {
    const images = segment.galleryUris||[];
    const scrollX = useRef(new Animated.Value(0)).current;
    if(!images.length) return null;
    return (
      <View style={styles.galleryContainer}>
        <AnimatedFlatList
          data={images}
          horizontal
          pagingEnabled
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          keyExtractor={(_,i)=>String(i)}
          onScroll={Animated.event(
            [{nativeEvent:{contentOffset:{x:scrollX}}}],
            {useNativeDriver:true}
          )}
          scrollEventThrottle={16}
          renderItem={({item})=>(
            <View style={styles.galleryItemWrapper}>
              <Image source={{uri:item as string}} style={styles.galleryImage} contentFit="cover"/>
            </View>
          )}
        />
        <View style={styles.paginationContainer}>
          {images.map((_,i)=>{
            const inputRange = [(i-1)*SCREEN_WIDTH, i*SCREEN_WIDTH, (i+1)*SCREEN_WIDTH];
            const opacity = scrollX.interpolate({inputRange,outputRange:[0.4,1,0.4],extrapolate:'clamp'});
            const scale   = scrollX.interpolate({inputRange,outputRange:[0.8,1.4,0.8],extrapolate:'clamp'});
            return <Animated.View key={i} style={[styles.paginationDot,{opacity,transform:[{scale}]}]}/>;
          })}
        </View>
        {segment.caption && <Text style={styles.captionText}>{segment.caption}</Text>}
      </View>
    );
  });

  /* 9. Product-link segment (NEW batched loader) --------------------- */
  const ProductSegment: React.FC<{ segment:ArticleSegment }> = React.memo(
    ({ segment }) => {
      const links = segment.linkedProducts ?? [];
      const [state, setState] = useState<'loading' | 'error' | 'done'>(
        links.length ? 'loading' : 'done'
      );
      const [products, setProducts] = useState<any[]>([]);

      useEffect(() => {
        if (!links.length) return;

        let mounted = true;
        (async () => {
          try {
            const fetched: any[] = [];

            /* batched in-queries */
            for (const slice of chunk(links.map(l => l.id))) {
              const snap = await firestore()
                .collection('products')
                .where(firestore.FieldPath.documentId(), 'in', slice)
                .get();
              snap.forEach(d => fetched.push({ id: d.id, ...(d.data() as any) }));
            }

            mounted && setProducts(fetched);
            mounted && setState('done');
          } catch (err) {
            crashlytics().recordError(err as Error);
            mounted && setState('error');
          }
        })();

        return () => { mounted = false; };
      }, [links]);

      if (state === 'loading') {
        return (
          <View style={styles.segmentWrapper}>
            <ActivityIndicator size="small" color={APP_COLORS.text}/>
          </View>
        );
      }
      if (state === 'error' || !products.length) return null;

      return (
        <View style={styles.segmentWrapper}>
          <Text style={styles.sectionHeading}>Items Mentioned</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{paddingLeft:LAYOUT_CONSTANTS.horizontalPadding}}
          >
            {products.map(p=>(
              <ProductCard
                key={p.id}
                cardWidth={200}
                product={{
                  id: p.id,
                  name: p.name,
                  price: typeof p.price === 'number' ? String(p.price) : (p.price ?? ''),
                  imageUrl: p.imageUrl,
                  businessName: p.businessName ?? p.merchantName,
                  merchantName: p.merchantName,
                  merchantId: p.merchantId,
                  ratingCount: p.ratingCount,
                  ratingTotal: p.ratingTotal,
                  promoCode: p.promoCode,
                  discountPercentage: p.discountPercentage,
                  type: p.type ?? 'product',
                  category: p.category ?? '',
                  address: p.address,
                  location: p.location,
                }}
                onPress={()=>navigation.navigate('ProductDetails',{product:p})}
              />
            ))}
          </ScrollView>
        </View>
      );
    }
  );

  /* ──────────────────────────────────────────────────────────────
     Screen render
  ─────────────────────────────────────────────────────────────── */

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={article.segments}
        keyExtractor={seg=>seg.id}
        renderItem={({item})=>{
          switch(item.type){
            case 'title':        return <TitleSegment segment={item}/>;
            case 'text':         return <TextSegment segment={item}/>;
            case 'photo':        return <PhotoSegment segment={item}/>;
            case 'video':        return <VideoSegment segment={item}/>;
            case 'poll':         return <PollSegment segment={item} articleId={article.id}/>;
            case 'list':         return <ListSegment segment={item}/>;
            case 'gallery':      return <GallerySegment segment={item}/>;
            case 'link_product': return <ProductSegment segment={item}/>;
            default:             return null;
          }
        }}
        ListHeaderComponent={
          <View style={styles.coverContainer}>
            <Image
              source={{uri:article.coverImageUri}}
              style={styles.coverImage}
              contentFit="cover"
            />
            <LinearGradient
              colors={['transparent','rgba(0,0,0,1)']}
              style={styles.coverGradient}
              start={{x:0,y:0}} end={{x:0,y:1}}
            />
            <TouchableOpacity
              style={styles.backButton}
              onPress={()=>navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={28} color={APP_COLORS.text}/>
            </TouchableOpacity>

            <View style={styles.reportFlagContainer}>
              <ReportFlag
                targetId={article.id}
                targetType="articles"
                onReportSubmitted={()=>Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)}
              />
            </View>

            <View style={styles.coverContent}>
              {article.category && (
                <View style={styles.categoryChip}>
                  <Text style={styles.categoryText}>{article.category}</Text>
                </View>
              )}
              <View style={styles.authorRow}>
                <Text style={styles.coverDateText}>{displayDate}</Text>
              </View>
              <Text style={styles.coverTitle}>{article.title}</Text>
            </View>
          </View>
        }
        contentContainerStyle={styles.scrollContent}
      />
    </SafeAreaView>
  );
}

/* ───────────────────────────────────────────────────────────────────
   Styles
──────────────────────────────────────────────────────────────────── */

const styles = StyleSheet.create({
  safeArea:{flex:1,backgroundColor:APP_COLORS.background},
  loadingIndicator:{marginTop:'50%'},
  scrollContent:{paddingBottom:LAYOUT_CONSTANTS.largeSpacing*2},

  /* cover */
  coverContainer:{width:'100%',height:COVER_HEIGHT,backgroundColor:APP_COLORS.lightGray},
  coverImage:{width:'100%',height:'100%'},
  coverGradient:{position:'absolute',left:0,right:0,bottom:0,height:COVER_HEIGHT*1.1},
  backButton:{position:'absolute',top:LAYOUT_CONSTANTS.mediumSpacing+40,left:LAYOUT_CONSTANTS.mediumSpacing,backgroundColor:APP_COLORS.white,borderRadius:24,padding:LAYOUT_CONSTANTS.smallSpacing},
  reportFlagContainer:{position:'absolute',top:LAYOUT_CONSTANTS.mediumSpacing+40,right:LAYOUT_CONSTANTS.mediumSpacing,zIndex:2,backgroundColor:APP_COLORS.white,borderRadius:24,padding:4},
  coverContent:{position:'absolute',bottom:LAYOUT_CONSTANTS.largeSpacing,left:LAYOUT_CONSTANTS.mediumSpacing,right:LAYOUT_CONSTANTS.mediumSpacing},
  categoryChip:{alignSelf:'flex-start',backgroundColor:APP_COLORS.white,paddingHorizontal:LAYOUT_CONSTANTS.mediumSpacing,paddingVertical:LAYOUT_CONSTANTS.smallSpacing,marginBottom:LAYOUT_CONSTANTS.mediumSpacing},
  categoryText:{fontFamily:'urbanist',fontWeight:'600',fontSize:16,color:APP_COLORS.text},
  authorRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:LAYOUT_CONSTANTS.smallSpacing},
  coverAuthor:{fontFamily:'urbanist',fontWeight:'400',fontSize:18,color:APP_COLORS.white},
  coverDateText:{fontFamily:'urbanist',fontWeight:'400',fontSize:18,color:APP_COLORS.white},
  coverTitle:{fontFamily:'tt-bold',fontSize:36,color:APP_COLORS.white},

  /* generic segment wrapper */
  segmentWrapper:{paddingHorizontal:LAYOUT_CONSTANTS.horizontalPadding,marginVertical:LAYOUT_CONSTANTS.mediumSpacing},
  fullWidthSegment:{paddingHorizontal:0},
  titleWrapper:{alignItems:'flex-start'},

  /* title segment */
  titleText:{fontFamily:'tt-xbold',fontSize:28,color:APP_COLORS.text,marginTop:LAYOUT_CONSTANTS.smallSpacing,lineHeight:TYPOGRAPHY.title.lineHeight*1.4},

  /* text */
  bodyText:{fontFamily:'tt-reg',fontSize:20,color:APP_COLORS.text,lineHeight:TYPOGRAPHY.body.lineHeight*1.4},

  /* media */
  segmentImage:{width:'100%',aspectRatio:IMAGE_ASPECT_RATIO},
  segmentVideo:{width:'100%',aspectRatio:IMAGE_ASPECT_RATIO},
  placeholderImage:{width:'100%',aspectRatio:IMAGE_ASPECT_RATIO,backgroundColor:APP_COLORS.lightGray,justifyContent:'center',alignItems:'center'},
  placeholderText:{fontFamily:'tt-thin',color:APP_COLORS.textSecondary},
  captionText:{fontFamily:'tt-thin',color:APP_COLORS.textSecondary,marginTop:LAYOUT_CONSTANTS.smallSpacing,textAlign:'center'},

  /* poll */
  pollHeaderRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:LAYOUT_CONSTANTS.mediumSpacing},
  pollLabelChip:{borderWidth:0.4,borderColor:'#4B5563',paddingHorizontal:24,paddingVertical:14,borderRadius:24},
  pollLabelChipText:{fontFamily:'Urbanist-Regular',fontWeight:'500',fontSize:18,color:APP_COLORS.text},
  pollVotesText:{fontFamily:'tt-bold',color:APP_COLORS.textSecondary},
  pollQuestion:{fontFamily:'tt-bold',fontSize:36,color:APP_COLORS.text,marginBottom:LAYOUT_CONSTANTS.mediumSpacing},
  pollOptionBox:{position:'relative',padding:LAYOUT_CONSTANTS.largeSpacing,borderWidth:0.4,borderColor:'#4B5563',marginBottom:LAYOUT_CONSTANTS.smallSpacing,overflow:'hidden'},
  pollOptionBoxSelected:{backgroundColor:APP_COLORS.lightGray,borderColor:APP_COLORS.text},
  pollProgressBar:{position:'absolute',top:0,bottom:0,left:0,backgroundColor:'rgba(76,76,76,0.09)'},
  pollOptionContent:{flexDirection:'row',alignItems:'center',zIndex:1},
  pollOptionBoxText:{fontFamily:'urbanist',fontWeight:'500',fontSize:20,color:APP_COLORS.text,flex:1},
  pollOptionPercentageText:{fontFamily:'urbanist-Bold',fontSize:18,color:APP_COLORS.text,marginLeft:4},
  voteButton:{padding:LAYOUT_CONSTANTS.largeSpacing,borderWidth:0.4,borderColor:APP_COLORS.text,backgroundColor:APP_COLORS.text,marginTop:LAYOUT_CONSTANTS.mediumSpacing,alignItems:'center',justifyContent:'center'},
  voteButtonText:{fontFamily:'urbanist',fontWeight:'700',fontSize:22,color:APP_COLORS.white},

  /* list */
  listItemContainer:{flexDirection:'row',alignItems:'flex-start',marginBottom:LAYOUT_CONSTANTS.mediumSpacing,backgroundColor:APP_COLORS.white,padding:LAYOUT_CONSTANTS.mediumSpacing,marginRight:LAYOUT_CONSTANTS.horizontalPadding,borderRadius:8},
  listNumberContainer:{width:54,height:54,borderRadius:28,borderWidth:0.4,borderColor:'#4B5563',justifyContent:'center',alignItems:'center',marginRight:LAYOUT_CONSTANTS.largeSpacing},
  listNumberText:{fontFamily:'tt-reg',fontSize:22,color:APP_COLORS.text},
  listContent:{flex:1},
  listLineText:{flexWrap:'wrap'},
  listTopicText:{fontFamily:'urbanist-Black',fontSize:20,color:APP_COLORS.text},
  listBodyText:{fontFamily:'tt-reg',fontSize:20,color:APP_COLORS.list},

  /* gallery */
  galleryContainer:{width:SCREEN_WIDTH,alignItems:'center',marginVertical:LAYOUT_CONSTANTS.largeSpacing},
  galleryItemWrapper:{width:SCREEN_WIDTH,justifyContent:'center',alignItems:'center'},
  galleryImage:{width:GALLERY_ITEM_SIZE,height:GALLERY_ITEM_SIZE,borderRadius:8,overflow:'hidden'},
  paginationContainer:{flexDirection:'row',justifyContent:'center',marginTop:LAYOUT_CONSTANTS.smallSpacing},
  paginationDot:{width:8,height:8,borderRadius:6,backgroundColor:'pink',marginHorizontal:8},

  /* product segment heading */
  sectionHeading:{fontSize:20,fontWeight:'600',color:'#000',marginBottom:8},

  /* error */
  errorContainer:{flex:1,justifyContent:'center',alignItems:'center',padding:LAYOUT_CONSTANTS.mediumSpacing},
  errorText:{color:APP_COLORS.danger,marginBottom:LAYOUT_CONSTANTS.smallSpacing},
  retryButton:{backgroundColor:APP_COLORS.text,padding:LAYOUT_CONSTANTS.smallSpacing,borderRadius:LAYOUT_CONSTANTS.smallRadius},
  retryButtonText:{color:APP_COLORS.white},
});