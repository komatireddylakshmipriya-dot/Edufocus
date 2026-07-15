import { notification } from 'antd'

const helper = {
    candidates: [],
    pc: null,
    videoSocket: null,
    
    peerConnectionInit: (videoSocket) => {
        let pc = new window.RTCPeerConnection({
            iceServers: [
                {
                    urls: 'stun:stun.l.google.com:19302'
                },
                {
                    urls: 'stun:stun1.l.google.com:19302'
                }
            ]
        });
        
        helper.videoSocket = videoSocket;
        helper.pc = pc;
        helper.pc.onicecandidate = helper.onIceCandidate;
        helper.pc.oniceconnectionstatechange = helper.onIceConnectionStateChange;
        return pc;
    },
    
    onIceCandidate: e => {
        console.log('🧊 ICE gathering state: ' + e.target.iceGatheringState);
        if (e.candidate) {
            helper.candidates.push(e.candidate);
        }
        else {
            console.log(`✅ ICE gathering complete. Sending ${helper.candidates.length} candidates`);
            helper.videoSocket.send(JSON.stringify({ candidate: helper.candidates }));
        }
    },
    
    addIceCandidate: candidate => {
        helper.pc.addIceCandidate(new RTCIceCandidate(candidate))
            .catch(err => console.log('Error adding ICE candidate:', err));
    },
    
    onIceConnectionStateChange: e => {
        console.log('🔗 ICE connection state: ' + helper.pc.iceConnectionState);
        if (helper.pc.iceConnectionState === 'disconnected') {
            if (helper.pc.restartIce) {
                console.log('🔄 Restarting ICE')
                helper.pc.restartIce();
            }
            else {
                console.log('🔄 Creating new offer for restart')
                helper.createOffer();
            }
        }
    },
    
    createOffer: () => {
        console.log('📞 Creating offer...')
        helper.pc.createOffer({ 
            offerToReceiveAudio: true, 
            offerToReceiveVideo: true 
        })
        .then(sdp => {
            helper.pc.setLocalDescription(new RTCSessionDescription(sdp))
                .then(() => {
                    console.log('✅ Offer created and set as local description');
                    helper.videoSocket.send(JSON.stringify({ makeOffer: { offer: sdp } }));
                })
                .catch(helper.error);
        })
        .catch(helper.error);
    },
    
    error: (err) => {
        console.error('❌ WebRTC Error:', err);
    },
    
    handleLocalMediaStreamError: (error) => {
        console.error('❌ getUserMedia error:', error);
        notification.error({
            message: '❌ Camera/Microphone Access Error',
            description: 'Please allow access to your camera and microphone to start video call',
            duration: 5
        })
    }
}

export default helper;