// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {Mapping} from 'clientnode'
import type {
    FocusEvent as ReactFocusEvent,
    ForwardedRef,
    KeyboardEvent as ReactKeyboardEvent,
    MouseEvent as ReactMouseEvent,
    ReactElement,
    ReactNode,
    SyntheticEvent,
    // NOTE: can be "RefObject" directly when migrated to react19.
    MutableRefObject as RefObject
} from 'react'
import type {GenericEvent} from 'react-generic-tools/type'
import type {
    TransitionChildren, TransitionProps
} from 'react-transition-group/Transition'
import type {PropertiesValidationMap} from 'web-component-wrapper/type'

import type {
    NormalizedSelection, SelectionDefinition, TypeDefinition
} from '../../type'

import type {
    IconProperties,
    InputReference,
    LowLevelBaseComponentProperties,
    MenuReference,
    TextAreaProperties,
    TextAreaReference,
    TextFieldProperties,
    TextInputProperties,
    TypeTextInputProperties
} from '../../implementations/type'

import type {Reference as CodeMirrorReference} from './CodeMirror/index'
import type {Reference as TipTapReference} from './Tiptap/index'

import type {
    AdapterWithReferences,
    CodeMirrorProperties as CodeEditorProperties,
    Component,
    DataTransformation,
    DataTransformSpecification,
    DefaultProperties,
    EditorReference,
    Model,
    ModelState,
    NativeType,
    Properties,
    Props,
    State,
    TiptapProperties as RichTextEditorProperties,
    ValueState
} from './type'

import {
    camelCaseToDelimited,
    copy,
    equals,
    extend,
    isFunction,
    isObject,
    LOCALES,
    mark
} from 'clientnode'

import {
    forwardRef,
    lazy,
    memo as memoize,
    Suspense,
    useCallback,
    useEffect,
    useId,
    useImperativeHandle,
    useState
} from 'react'
import GenericAnimate from 'react-generic-animate'
import Dummy from 'react-generic-dummy'
import {useMemorizedValue, useReferenceState} from 'react-generic-tools'

import Error from '#implementations/Error'
import Icon from '#implementations/Icon'
import IconButton from '#implementations/IconButton'
import Menu from '#implementations/Menu'
import Select from '#implementations/Select'
import TextField from '#implementations/TextField'
import Textarea from '#implementations/TextArea'

import {
    deriveMissingPropertiesFromState as deriveMissingBasePropertiesFromState,
    determineInitialValue,
    determineInitialRepresentation,
    formatValue,
    getConsolidatedProperties as getBaseConsolidatedProperties,
    getLabelAndValues,
    getValueFromSelection,
    mapPropertiesIntoModel,
    normalizeSelection,
    parseValue,
    renderMessage,
    translateKnownSymbols,
    triggerCallbackIfExists,
    wrapStateSetter
} from '../../helper'

import WrapConfigurations from '../Wrapper/WrapConfigurations'
import WrapTooltip from '../Wrapper/WrapTooltip'

import {
    CSS_CLASS_NAMES,
    determineValidationState,
    lockAnimation,
    plusToXAnimation,
    preventEnterKeyPropagation,
    suggestionMatches,
    TIPTAP_DEFAULT_OPTIONS,
    UseAnimations,
    usePropertiesChangedIndicator
} from './helper'
import TRANSFORMER from './transformer'
import {
    defaultModelState, defaultProperties, propertyTypes, renderProperties
} from './type'
// endregion
export {
    CODE_EDITOR_OPTIONS,

    CSS_CLASS_NAMES,

    determineValidationState,
    preventEnterKeyPropagation,
    suggestionMatches,

    TIPTAP_DEFAULT_OPTIONS
} from './helper'
export const INPUT_TRANSFORMER = TRANSFORMER
/*
    NOTE: Editors (and their heavy dependencies) are only loaded when an input
    really needs them. They are referenced via their public package entry
    points to remain separate modules in the final bundle (instead of
    internal chunks which could not be resolved by consumers).
*/
const CodeEditorComponent = lazy(() =>
    import('react-input-material/components/TextInput/CodeMirror')
)
const RichTextEditorComponent = lazy(() =>
    import('react-input-material/components/TextInput/Tiptap')
)

/**
 * Generic text input wrapper component which automatically determines a useful
 * input field depending on given model specification.
 * Dataflow:
 * 1. On-Render all states are merged with given properties into a normalized
 *    property object.
 * 2. Properties, corresponding state values and sub node instances are saved
 *    into a "ref" object (to make them accessible from the outside for example
 *    for wrapper like web-components).
 * 3. Event handler saves corresponding data modifications into state and
 *    normalized properties object.
 * 4. All state changes except selection changes trigger an "onChange" event
 *    which delivers the consolidated properties object (with latest
 *    modifications included).
 * @property displayName - Descriptive name for component to show in web
 * developer tools.
 * @param props - Given components properties.
 * @param reference - Reference object to forward internal state.
 * @returns React elements.
 */
export const TextInputInner = function<Type = unknown>(
    props: Props<Type>, reference?: ForwardedRef<AdapterWithReferences<Type>>
): ReactElement {
    const defaultID = useId()
    const id = props.id ?? defaultID
    // region context helper
    /// region render helper
    /**
     * Applies icon preset configurations.
     * @param options - Icon options to extend of known preset identified.
     * @returns Given potential extended icon configuration.
     */
    const applyIconPreset = (
        options?: Properties['leadingIcon']
    ): Properties['leadingIcon'] | undefined => {
        if (options === 'clear_preset') {
            /**
             * Resets the value to its default on click or enter and space key
             * presses.
             * @param event - Triggering keyboard or mouse event.
             */
            const handler = (
                event: ReactKeyboardEvent | ReactMouseEvent
            ): void => {
                if (
                    (event as ReactKeyboardEvent).code &&
                    !['Enter', 'Space'].includes(
                        (event as ReactKeyboardEvent).code
                    )
                )
                    return

                event.preventDefault()
                event.stopPropagation()

                onChangeValue(parseValue<Type>(
                    properties,
                    properties.default as Type,
                    TextInput.transformer,
                    !controlled && properties.model.trim
                ))
            }

            const hide =
                equals(properties.value, properties.default) as boolean ||
                [null, undefined].includes(properties.value as null) &&
                [null, undefined].includes(properties.default as null)
            return {
                icon: <GenericAnimate in={!hide}>
                    {(
                        UseAnimations &&
                        !(UseAnimations as Partial<typeof Dummy>).isDummy &&
                        plusToXAnimation
                    ) ?
                        <UseAnimations
                            animation={plusToXAnimation}
                            active={Boolean(properties.value)}
                        /> :
                        <Icon icon="clear" />
                    }
                </GenericAnimate>,

                componentProperties: {
                    'aria-hidden': hide ? 'true' : 'false',
                    'tab-index': hide ? -1 : 0
                },

                onClick: handler,
                onKeyDown: handler,

                strategy: 'component',
                tooltip: 'Clear input'
            }
        }

        if (options === 'password_preset') {
            /**
             * Toggles the hidden state on click or enter and space key
             * presses.
             * @param event - Triggering keyboard or mouse event.
             */
            const handler = (
                event: ReactKeyboardEvent | ReactMouseEvent
            ): void => {
                if (
                    (event as ReactKeyboardEvent).code &&
                    !['Enter', 'Space'].includes(
                        (event as ReactKeyboardEvent).code
                    )
                )
                    return

                event.preventDefault()
                event.stopPropagation()

                setHidden((value: boolean | undefined): boolean => {
                    if (value === undefined)
                        value = properties.hidden
                    properties.hidden = !value

                    onChange(event)

                    return properties.hidden
                })
            }

            return {
                icon: (
                    UseAnimations &&
                    !(UseAnimations as Partial<typeof Dummy>).isDummy &&
                    lockAnimation
                ) ?
                    <UseAnimations
                        animation={lockAnimation} active={!properties.hidden}
                    /> :
                    properties.hidden ? 'lock_open' : 'lock',

                onClick: handler,
                onKeyDown: handler,

                strategy: 'component',
                tooltip: `${(properties.hidden ? 'Show' : 'Hide')} password`
            }
        }

        if (options) {
            if (typeof options === 'string')
                options = {icon: options}

            if (!Object.prototype.hasOwnProperty.call(options, 'onClick')) {
                options.domNodeProperties = options.domNodeProperties ?? {}
                options.domNodeProperties['tab-index'] = -1
                options.domNodeProperties['aria-hidden'] = true
            }
        }

        return options
    }
    /**
     * Derives native input type from given input property configuration.
     * @param properties - Input configuration to derive native input type
     * from.
     * @returns Determined input type.
     */
    const determineNativeType = (
        properties: Properties<Type>
    ): NativeType =>
        (
            properties.type === 'string' ?
                properties.hidden ?
                    'password' :
                    useSuggestions ?
                        'search' :
                        'text' :
                transformer[
                    properties.type as keyof DataTransformation
                ]?.type ?? properties.type
        ) as NativeType
    /**
     * Render help or error texts with current validation state color.
     * @returns Determined renderable markup specification.
     */
    const renderHelpText = (): ReactElement => <>
        <GenericAnimate
            in={
                properties.selectableEditor &&
                properties.type === 'string' &&
                properties.editor !== 'plain'
            }
        >
            <IconButton
                classNames={[
                    properties.editor.startsWith('code') ?
                        CSS_CLASS_NAMES.textInputCodeEditorButton :
                        CSS_CLASS_NAMES.textInputRichtextEditorButton
                ]}

                domNodeProperties={{
                    'aria-label': properties.editorIsActive ?
                        'plain' :
                        properties.editor.startsWith('code') ?
                            'code' :
                            'richtext'
                }}
                icon={
                    properties.editorIsActive ?
                        'subject' :
                        properties.editor.startsWith('code') ?
                            'code' :
                            'text_format'
                }
                onClick={onChangeEditorIsActive}
            />
        </GenericAnimate>
        <GenericAnimate in={Boolean(properties.declaration)}>
            <IconButton
                aria-expanded={properties.showDeclaration ? 'true' : 'false'}
                aria-label="declaration"

                value={properties.showDeclaration}

                icon="more_horiz"
                onIcon="more_vert"

                onChange={onChangeShowDeclaration}
            />
        </GenericAnimate>
        <GenericAnimate
            id={`${id}-declaration`} in={properties.showDeclaration}
        >
            {properties.declaration}
        </GenericAnimate>
        <GenericAnimate
            in={
                !properties.showDeclaration &&
                properties.invalid &&
                properties.showValidationState &&
                (properties.showInitialValidationState || properties.visited)
            }
        >
            <Error applyToChildren>
                <span id={`${id}-error-message`}>
                    {renderMessage(
                        properties.invalidMaximum &&
                        properties.maximumText ||
                        properties.invalidMaximumLength &&
                        properties.maximumLengthText ||
                        properties.invalidMinimum &&
                        properties.minimumText ||
                        properties.invalidMinimumLength &&
                        properties.minimumLengthText ||
                        properties.invalidInvertedPattern &&
                        properties.invertedPatternText ||
                        properties.invalidPattern &&
                        properties.patternText ||
                        properties.invalidRequired &&
                        properties.requiredText,
                        {
                            formatValue: (value: Type): string =>
                                formatValue<Type>(
                                    properties, value, transformer
                                ),
                            ...properties
                        }
                    )}
                </span>
            </Error>
        </GenericAnimate>
    </>
    /**
     * Wraps given component with animation component if given condition holds.
     * @param content - Component or string to wrap.
     * @param propertiesOrInCondition - Animation properties or in condition
     * only.
     * @param doAnimationCondition - Show condition.
     * @returns Wrapped component.
     */
    const wrapAnimationConditionally = (
        content: TransitionChildren,
        propertiesOrInCondition: (
            boolean | Partial<TransitionProps<HTMLElement | undefined>>
        ) = {},
        doAnimationCondition = true
    ): ReactNode => {
        if (typeof propertiesOrInCondition === 'boolean')
            return (doAnimationCondition ?
                <GenericAnimate in={propertiesOrInCondition}>
                    {content}
                </GenericAnimate> :
                propertiesOrInCondition ? content : ''
            ) as ReactNode

        return (doAnimationCondition ?
            <GenericAnimate {...propertiesOrInCondition}>
                {content}
            </GenericAnimate> :
            propertiesOrInCondition.in ? content : ''
        ) as ReactNode
    }
    /**
     * If given icon options has an additional tooltip configuration integrate
     * a wrapping tooltip component into given configuration and remove initial
     * tooltip configuration.
     * @param options - Icon configuration potential extended a tooltip
     * configuration.
     * @returns Resolved icon configuration.
     */
    const wrapIconWithTooltip = (
        options?: Properties['leadingIcon']
    ): IconProperties | undefined => {
        if (typeof options === 'object' && options.tooltip) {
            const tooltip: Properties['tooltip'] = options.tooltip
            options = {...options}
            delete options.tooltip
            const nestedOptions: IconProperties = {...options}
            options.strategy = 'component'

            options.icon = <WrapTooltip value={tooltip}>
                <Icon {...nestedOptions} />
            </WrapTooltip>
        }

        return options as IconProperties | undefined
    }
    /// endregion
    /// region property aggregation
    /**
     * Fills missing given properties from the current internal state.
     */
    const deriveMissingPropertiesFromState = () => {
        if (givenProperties.editorIsActive === undefined)
            givenProperties.editorIsActive = editorIsActive

        if (givenProperties.hidden === undefined)
            givenProperties.hidden = hidden

        /*
            NOTE: This logic is important to re-determine representation when a
            new value is provided via properties.
        */
        if (givenProperties.representation === undefined)
            givenProperties.representation = valueState.representation

        if (givenProperties.showDeclaration === undefined)
            givenProperties.showDeclaration = showDeclaration

        deriveMissingBasePropertiesFromState<Props<Type>, ValueState<Type>>(
            givenProperties, valueState
        )

        if (givenProperties.value === undefined) {
            if (
                givenProperties.representation === undefined &&
                givenProperties.model?.value === undefined
            )
                givenProperties.representation = valueState.representation
        } else if (
            !representationControlled &&
            givenProperties.value !== valueState.value
        )
            /*
                NOTE: Set representation to "undefined" to trigger to derive
                current representation from current value.
            */
            givenProperties.representation = undefined
    }
    /**
     * Synchronizes property, state and model configuration:
     * Properties overwrites default properties which overwrites default model
     * properties.
     * @param properties - Properties to merge.
     * @returns Default properties.
     */
    const mapPropertiesAndValidationStateIntoModel = (
        properties: Props<Type>
    ): DefaultProperties<Type> => {
        const result: DefaultProperties<Type> =
            mapPropertiesIntoModel<Props<Type>, DefaultProperties<Type>>(
                properties,
                TextInput.defaultProperties.model as unknown as Model<Type>
            )

        result.model.value = parseValue<Type>(
            result,
            result.model.value,
            transformer,
            !controlled && properties.model?.trim
        )

        determineValidationState<Type>(
            result, result.model.state as ModelState
        )

        return result
    }
    /**
     * Calculate external properties (a set of all configurable properties).
     * @param properties - Properties to merge.
     * @returns External properties object.
     */
    const getConsolidatedProperties = (
        properties: Props<Type>
    ): Properties<Type> => {
        const result: Properties<Type> =
            getBaseConsolidatedProperties<Props<Type>, Properties<Type>>(
                mapPropertiesAndValidationStateIntoModel(properties) as
                    Props<Type>
            )

        if (['plain', 'text'].includes(result.editor))
            result.selectableEditor = false

        // NOTE: If only an editor is specified it should be displayed.
        if (!(result.selectableEditor || result.editor === 'plain'))
            result.editorIsActive = true

        if (typeof result.representation !== 'string')
            result.representation = formatValue<Type>(
                result,
                result.value as null | Type,
                transformer,
                /*
                    NOTE: Handle two cases:

                    1. Representation has to be determined initially
                       (-> usually no focus).
                    2. Representation was set from the outside
                       (-> usually no focus).
                */
                !result.focused
            )

        return result
    }
    /// endregion
    // endregion
    // region properties
    const givenProps: Props<Type> = translateKnownSymbols(props)

    const [editorIsActive, setEditorIsActive] = useState(
        givenProps.editorIsInitiallyActive || false
    )
    const [hidden, setHidden] = useState<boolean | undefined>()
    const [isSuggestionOpen, setIsSuggestionOpen] = useState<boolean>(false)
    const [showDeclaration, setShowDeclaration] = useState<boolean>(false)

    let initialValue: null | Type = determineInitialValue<Type>(
        givenProps, TextInput.defaultProperties.model.default as Type
    )
    if (initialValue instanceof Date)
        initialValue = (initialValue.getTime() / 1000) as unknown as Type
    /*
        NOTE: Extend default properties with given properties while letting
        default property object untouched for unchanged usage in other
        instances.
    */
    const givenProperties: Props<Type> = extend<Props<Type>>(
        true,
        copy<Props<Type>>(TextInput.defaultProperties as Props<Type>),
        givenProps
    )

    const type: TypeDefinition =
        givenProperties.type as keyof DataTransformation | null ||
        givenProperties.model?.type ||
        'string'
    const transformer: DataTransformation =
        givenProperties.transformer ?
            {
                ...TextInput.transformer,
                [type as string]: extend<DataTransformSpecification<Type>>(
                    true,
                    copy(
                        TextInput.transformer[
                            type as keyof DataTransformation
                        ] as DataTransformSpecification<Type> | null
                    ) ||
                    {},
                    givenProperties.transformer as
                        DataTransformSpecification<Type>
                )
            } :
            TextInput.transformer
    // region selection normalization
    let [selection, setSelection] =
        useState<AbortController | Properties['selection']>()
    if (givenProperties.selection || givenProperties.model?.selection)
        selection =
            givenProperties.selection ||
            givenProperties.model?.selection as
                SelectionDefinition
    if (
        !selection &&
        (givenProperties.type || givenProperties.model?.type) === 'boolean'
    )
        selection = [
            {label: 'No', value: false},
            {label: 'Yes', value: true}
        ]
    const normalizedSelection: NormalizedSelection | null | undefined =
        selection instanceof AbortController ?
            [] :
            normalizeSelection(selection, givenProperties.labels)
    const [suggestionLabels, suggestionValues] =
        selection instanceof AbortController ?
            [[], []] :
            getLabelAndValues(normalizedSelection)
    // endregion
    /*
        NOTE: This values have to share the same state item since they have to
        be updated in one event loop (set state callback).
    */
    let [valueState, setValueState] = useState<ValueState<Type, ModelState>>(
        () => ({
            modelState: {...TextInput.defaultModelState},
            representation: determineInitialRepresentation<Type>(
                givenProperties as DefaultProperties<Type>,
                TextInput.defaultProperties as
                    unknown as
                    DefaultProperties<Type>,
                initialValue,
                transformer,
                normalizedSelection
            ),
            value: initialValue
        })
    )
    /*
        NOTE: Sometimes we need real given properties or derived (default
        extended) "given" properties.
    */
    const controlled: boolean =
        !givenProperties.enforceUncontrolled &&
        (
            givenProps.model?.value !== undefined ||
            givenProps.value !== undefined
        ) &&
        Boolean(givenProps.onChange || givenProps.onChangeValue)
    const representationControlled: boolean =
        controlled && givenProps.representation !== undefined

    deriveMissingPropertiesFromState()

    const properties: Properties<Type> =
        getConsolidatedProperties(givenProperties)

    if (properties.hidden === undefined)
        properties.hidden = properties.name.startsWith('password')
    /// region synchronize properties into state where values are not controlled
    if (properties.editorIsActive !== editorIsActive)
        setEditorIsActive(properties.editorIsActive)
    if (properties.hidden !== hidden)
        setHidden(properties.hidden)
    if (properties.showDeclaration !== showDeclaration)
        setShowDeclaration(properties.showDeclaration)

    const currentValueState: ValueState<Type, ModelState> = {
        modelState: properties.model.state as ModelState,
        representation: properties.representation,
        value: properties.value ?? null
    }
    /*
        NOTE: If value is controlled only trigger/save state changes when model
        state has changed.
    */
    if (
        !controlled &&
        (
            !equals(properties.value, valueState.value) ||
            properties.representation !== valueState.representation
        ) ||
        !equals(properties.model.state, valueState.modelState)
    )
        setValueState(currentValueState)
    if (controlled)
        setValueState = wrapStateSetter<ValueState<Type, ModelState>>(
            setValueState, currentValueState
        )
    /// endregion
    const propertiesChangedIndicator =
        usePropertiesChangedIndicator<Type>(properties)
    // endregion
    // region event handler
    /**
     * Triggered on blur events.
     * @param event - Event object.
     */
    const onBlur = useCallback(
        (event: ReactFocusEvent<HTMLDivElement>): void => {
            setValueState((
                oldValueState: ValueState<Type, ModelState>
            ): ValueState<Type, ModelState> => {
                if (
                    event.relatedTarget &&
                    wrapperReference?.contains(
                        event.relatedTarget as unknown as Node
                    )
                )
                    return oldValueState

                setIsSuggestionOpen(false)

                let changed = false
                let stateChanged = false

                if (oldValueState.modelState.focused) {
                    properties.focused = false
                    changed = true
                    stateChanged = true
                }

                if (!oldValueState.modelState.visited) {
                    properties.visited = true
                    changed = true
                    stateChanged = true
                }

                if (!useSuggestions || properties.suggestSelection) {
                    const candidate: null | Type = getValueFromSelection<Type>(
                        properties.representation, normalizedSelection
                    )
                    if (candidate === null) {
                        properties.value = parseValue<Type>(
                            properties,
                            properties.value,
                            transformer,
                            properties.model.trim
                        )
                        properties.representation = formatValue<Type>(
                            properties, properties.value, transformer
                        )
                    } else
                        properties.value = candidate
                }

                if (
                    !equals(oldValueState.value, properties.value) ||
                    oldValueState.representation !== properties.representation
                )
                    changed = true

                if (changed)
                    onChange(event)

                if (!equals(oldValueState.value, properties.value))
                    triggerCallbackIfExists<Properties<Type>>(
                        properties,
                        'changeValue',
                        controlled,
                        properties.value,
                        event,
                        properties
                    )

                if (stateChanged)
                    triggerCallbackIfExists<Properties<Type>>(
                        properties,
                        'changeState',
                        controlled,
                        properties.model.state,
                        event,
                        properties
                    )

                triggerCallbackIfExists<Properties<Type>>(
                    properties, 'blur', controlled, event, properties
                )

                return changed ?
                    {
                        modelState: properties.model.state,
                        representation: properties.representation,
                        value: properties.value as null | Type
                    } as ValueState<Type, ModelState> :
                    oldValueState
            })
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on any change events. Consolidates properties object and
     * triggers given on change callbacks.
     * @param event - Potential event object.
     */
    const onChange = useCallback(
        (event: GenericEvent): void => {
            extend(
                true,
                properties,
                getConsolidatedProperties(
                    /*
                        Workaround since "Type" isn't identified as subset of
                        "RecursivePartial<Type>" yet.
                    */
                    properties as unknown as Props<Type>
                )
            )

            triggerCallbackIfExists<Properties<Type>>(
                properties, 'change', controlled, properties, event
            )
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered when editor is active indicator should be changed.
     * @param event - Mouse event object.
     */
    const onChangeEditorIsActive = useCallback(
        (event: ReactMouseEvent) => {
            event.preventDefault()
            event.stopPropagation()

            setEditorIsActive((editorIsActive) => {
                properties.editorIsActive = !editorIsActive

                onChange(event)

                triggerCallbackIfExists<Properties<Type>>(
                    properties,
                    'changeEditorIsActive',
                    controlled,
                    properties.editorIsActive,
                    event,
                    properties
                )

                return properties.editorIsActive
            })
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered when show declaration indicator should be changed.
     * @param event - Potential event object.
     */
    const onChangeShowDeclaration = useCallback(
        (event?: SyntheticEvent) => {
            setShowDeclaration((value: boolean): boolean => {
                properties.showDeclaration = !value

                onChange(event as unknown as GenericEvent)

                triggerCallbackIfExists<Properties<Type>>(
                    properties,
                    'changeShowDeclaration',
                    controlled,
                    properties.showDeclaration,
                    event,
                    properties
                )

                return properties.showDeclaration
            })
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered when ever the value changes.
     * Takes a given value or determines it from given event object and
     * generates new value state (internal value, representation and validation
     * states). Derived event handler will be triggered when internal state has
     * been consolidated.
     * @param eventOrValue - Event object or new value.
     * @param selectedIndex - Indicates whether given event was triggered by a
     * selection.
     */
    const onChangeValue = useCallback(
        (
            eventOrValue: GenericEvent<Type> | Type, selectedIndex = -1
        ): void => {
            setIsSuggestionOpen(true)

            let event: GenericEvent
            if (isObject(eventOrValue)) {
                event = eventOrValue as unknown as GenericEvent
                const target: HTMLInputElement | null | undefined =
                    event.target as HTMLInputElement | null ||
                    event.detail as HTMLInputElement | null
                if (target)
                    properties.value = typeof target.value === 'undefined' ?
                        null as Type :
                        target.value as Type
                else
                    properties.value = eventOrValue as Type
            } else
                properties.value = eventOrValue as Type

            /**
             * Updates the value state from current properties and triggers
             * change, validation, change value, change state and select
             * callbacks if needed.
             */
            const setHelper = (): void => {
                setValueState((
                    oldValueState: ValueState<Type, ModelState>
                ): ValueState<Type, ModelState> => {
                    if (
                        !representationControlled &&
                        oldValueState.representation ===
                        properties.representation &&
                        /*
                            NOTE: Unstable intermediate states have to be
                            synced of a suggestion creator was pending.
                        */
                        !properties.suggestionCreator &&
                        selectedIndex === -1
                    )
                        /*
                            NOTE: No representation update and no controlled
                            value or representation:

                                -> No value update
                                -> No state update
                                -> Nothing to trigger
                        */
                        return oldValueState

                    const valueState: ValueState<Type, ModelState> = {
                        ...oldValueState,
                        representation: properties.representation
                    }

                    if (
                        !controlled &&
                        equals(oldValueState.value, properties.value)
                    )
                        /*
                            NOTE: No value update and no controlled value:

                                -> No state update
                                -> Nothing to trigger
                        */
                        return valueState

                    valueState.value = properties.value as null | Type

                    let stateChanged = false

                    if (oldValueState.modelState.pristine) {
                        properties.dirty = true
                        properties.pristine = false
                        stateChanged = true
                    }

                    onChange(event)

                    if (determineValidationState<Type>(
                        properties as DefaultProperties<Type>,
                        oldValueState.modelState
                    ))
                        stateChanged = true

                    triggerCallbackIfExists<Properties<Type>>(
                        properties,
                        'changeValue',
                        controlled,
                        properties.value,
                        event,
                        properties
                    )

                    if (stateChanged && properties.model.state) {
                        valueState.modelState = properties.model.state

                        triggerCallbackIfExists<Properties<Type>>(
                            properties,
                            'changeState',
                            controlled,
                            properties.model.state,
                            event,
                            properties
                        )
                    }

                    if (isSelection || selectedIndex !== -1)
                        triggerCallbackIfExists<Properties<Type>>(
                            properties,
                            'select',
                            controlled,
                            event,
                            properties
                        )

                    return valueState
                })
            }

            const trim = !controlled && properties.model.trim

            properties.representation = selectedIndex !== -1 ?
                currentSuggestionLabels[selectedIndex] :
                typeof properties.value === 'string' ?
                    properties.value :
                    formatValue<Type>(properties, properties.value, transformer)

            if (!useSuggestions) {
                properties.value = parseValue<Type>(
                    properties,
                    properties.value,
                    transformer,
                    trim
                )

                setHelper()
            } else if (properties.suggestionCreator) {
                const abortController = new AbortController()

                /**
                 * Applies retrieved suggestions, derives the value from them
                 * and updates the state unless the request was aborted.
                 * @param results - Retrieved suggestions.
                 */
                const onResultsRetrieved = (
                    results?: SelectionDefinition
                ): void => {
                    if (abortController.signal.aborted)
                        return

                    /*
                        NOTE: A synchronous retrieved selection may have to
                        stop a pending (slower) asynchronous request.
                    */
                    setSelection((
                        oldSelection?: AbortController | Properties['selection']
                    ): Properties['selection'] | undefined => {
                        if (
                            oldSelection instanceof AbortController &&
                            !oldSelection.signal.aborted
                        )
                            oldSelection.abort()

                        return results
                    })

                    if (selectedIndex === -1) {
                        const result: Type = getValueFromSelection<Type>(
                            properties.representation,
                            normalizeSelection(results)
                        )

                        if (result !== null || properties.searchSelection)
                            properties.value = result
                        else
                            properties.value = parseValue<Type>(
                                properties,
                                properties.representation as unknown as Type,
                                transformer,
                                trim
                            )
                    }

                    setHelper()
                }

                /*
                    Trigger asynchronous suggestions retrieving and delayed
                    state consolidation.
                */
                const result: (
                    Properties['selection'] | Promise<Properties['selection']>
                    ) = properties.suggestionCreator({
                    abortController,
                    properties,
                    query: properties.representation as string
                })

                if ((result as Promise<Properties['selection']> | null)?.then) {
                    setSelection((
                        oldSelection?: AbortController | Properties['selection']
                    ): AbortController => {
                        if (
                            oldSelection instanceof AbortController &&
                            !oldSelection.signal.aborted
                        )
                            oldSelection.abort()

                        return abortController
                    })
                    /*
                        NOTE: Immediate sync current representation to maintain
                        cursor state.
                    */
                    setValueState((
                        oldValueState: ValueState<Type, ModelState>
                    ): ValueState<Type, ModelState> => ({
                        ...oldValueState,
                        representation: properties.representation
                    }))

                    ;(result as Promise<Properties['selection']>).then(
                        onResultsRetrieved,
                        /*
                            NOTE: Avoid to through an exception when aborting
                            the request intentionally.
                        */
                        () => {
                            // Do nothing regardless of an error.
                        }
                    )
                } else
                    onResultsRetrieved(result as Properties['selection'])
            } else {
                if (selectedIndex === -1) {
                    /*
                        Map value from given selections and trigger state
                        consolidation.
                    */
                    const result: null | Type = getValueFromSelection<Type>(
                        properties.representation, normalizedSelection
                    )

                    if (result !== null || properties.searchSelection)
                        properties.value = result
                    else
                        properties.value = parseValue<Type>(
                            properties,
                            properties.representation as unknown as Type,
                            transformer,
                            trim
                        )
                }

                setHelper()
            }
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on click events.
     * @param event - Mouse event object.
     */
    const onClick = useCallback(
        (event: ReactMouseEvent) => {
            onSelectionChange(event)

            triggerCallbackIfExists<Properties<Type>>(
                properties, 'click', controlled, event, properties
            )

            onTouch(event)
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on focus events and opens suggestions.
     * @param event - Focus event object.
     */
    const triggerOnFocusAndOpenSuggestions = useCallback(
        (event: ReactFocusEvent) => {
            setIsSuggestionOpen(true)

            onFocus(event)
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on focus events.
     * @param event - Focus event object.
     */
    const onFocus = useCallback(
        (event: ReactFocusEvent) => {
            triggerCallbackIfExists<Properties<Type>>(
                properties, 'focus', controlled, event, properties
            )

            onTouch(event)
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on key down events.
     * @param event - Key up event object.
     */
    const onKeyDown = useCallback(
        (event: ReactKeyboardEvent): void => {
            if (
                !properties.disabled &&
                useSuggestions &&
                'ArrowDown' === event.code &&
                event.target === inputReference?.input
            )
                menuReference?.focusItem(0)

            /*
                NOTE: We do not want to forward keydown enter events coming
                from textareas.
            */
            if (
                isSelection ||
                properties.type === 'string' &&
                properties.editor !== 'plain'
            )
                preventEnterKeyPropagation(event)

            triggerCallbackIfExists<Properties<Type>>(
                properties, 'keyDown', controlled, event, properties
            )
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on key up events.
     * @param event - Key up event object.
     */
    const onKeyUp = useCallback(
        (event: ReactKeyboardEvent) => {
            // NOTE: Avoid breaking password-filler on non textarea fields!
            if (event.code) {
                onSelectionChange(event)

                triggerCallbackIfExists<Properties<Type>>(
                    properties, 'keyUp', controlled, event, properties
                )
            }
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on selection change events.
     * @param event - Event which triggered selection change.
     */
    const onSelectionChange = useCallback(
        (event: GenericEvent) => {
            triggerCallbackIfExists<Properties<Type>>(
                properties, 'selectionChange', controlled, event, properties
            )
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggers on start interacting with the input.
     * @param event - Event object which triggered interaction.
     */
    const onTouch = useCallback(
        (event: ReactFocusEvent | ReactMouseEvent): void => {
            setValueState((
                oldValueState: ValueState<Type, ModelState>
            ): ValueState<Type, ModelState> => {
                let changedState = false

                if (!oldValueState.modelState.focused) {
                    properties.focused = true
                    changedState = true
                }

                if (oldValueState.modelState.untouched) {
                    properties.touched = true
                    properties.untouched = false
                    changedState = true
                }

                let result: ValueState<Type, ModelState> = oldValueState

                if (changedState) {
                    onChange(event)

                    result = {
                        ...oldValueState,
                        modelState: properties.model.state as ModelState
                    }

                    triggerCallbackIfExists<Properties<Type>>(
                        properties,
                        'changeState',
                        controlled,
                        properties.model.state,
                        event,
                        properties
                    )
                }

                triggerCallbackIfExists<Properties<Type>>(
                    properties, 'touch', controlled, event, properties
                )

                return result
            })
        },
        [propertiesChangedIndicator]
    )
    // endregion
    // region export references
    const [inputReference, setInputReference] = useReferenceState<
        CodeMirrorReference | InputReference | TipTapReference | null
    >(null)
    const [menuReference, setMenuReference] =
        useReferenceState<MenuReference | null>(null)
    const [wrapperReference, setWrapperReference] =
        useReferenceState<HTMLDivElement | null>(null)

    useImperativeHandle(
        reference,
        (): AdapterWithReferences<Type> => {
            const state: State<Type> =
                {modelState: properties.model.state} as State<Type>

            for (const name of [
                'editorIsActive', 'hidden', 'showDeclaration'
            ] as const)
                if (!Object.prototype.hasOwnProperty.call(givenProps, name))
                    state[name] = properties[name] ?? false

            if (!representationControlled)
                state.representation = properties.representation
            if (!controlled)
                state.value = properties.value as null | Type

            return {
                properties,
                references: {
                    input: inputReference,
                    menu: menuReference,
                    wrapper: wrapperReference
                },
                state
            }
        },
        [
            propertiesChangedIndicator,

            inputReference,
            menuReference,
            wrapperReference
        ]
    )
    // endregion
    // region intermediate render properties
    const textInputProperties: Partial<TextInputProperties<Type>> = {
        ref: setInputReference as unknown as RefObject<InputReference | null>,
        /*
            NOTE: If not, set label with forbidden symbols will automatically
            be used.
        */
        id,

        componentProperties: properties.componentProperties,
        domNodeProperties: properties.domNodeProperties,

        onClick,
        onFocus: triggerOnFocusAndOpenSuggestions as
            LowLevelBaseComponentProperties['onFocus'],

        disabled: properties.disabled,
        invalid: (
            properties.invalid &&
            properties.showValidationState &&
            (properties.showInitialValidationState || properties.visited)
        ),

        helpText: {
            children: renderHelpText(),
            persistent: true
        },
        name: properties.name || properties.description,
        label: properties.description || properties.name
        /*
            NOTE: Validation is not handled by the low level component like
            this:

            pattern: properties.pattern,
            required: properties.required
        */
    }
    const typeTextInputProperties: Partial<TypeTextInputProperties<Type>> = {
        placeholder: properties.placeholder,
        characterCount:
            typeof properties.maximumLength === 'number' &&
            !isNaN(properties.maximumLength) &&
            properties.maximumLength >= 0,

        value: properties.representation as Type,

        /*
            NOTE: Disabled input fields are not focusable via keyboard which
            makes them unreachable for blind people using e.g. screen readers.
            That's why the label gets a tabindex to make the input focusable.
        */
        domNodeProperties: {
            'tab-index': properties.disabled ? '0' : '-1',
            ...properties.domNodeProperties
        },

        onKeyUp
    }

    const isAdvancedEditor: boolean = (
        !properties.selection &&
        properties.type === 'string' &&
        properties.editorIsActive &&
        (
            properties.editor === 'code' ||
            properties.editor.startsWith('code(') &&
            properties.editor.endsWith(')') ||
            properties.editor === 'richtext' ||
            properties.editor.startsWith('richtext(') &&
            properties.editor.endsWith(')')
        )
    )
    const isCodeEditor =
        isAdvancedEditor && properties.editor.startsWith('code')

    const currentRenderableSuggestions: (
        Array<Array<ReactElement> | ReactElement>
    ) = []
    const currentSuggestionLabels: Array<ReactNode | string> = []
    const currentSuggestionValues: Array<unknown> = []
    const useSuggestions = Boolean(
        properties.suggestionCreator ||
        suggestionLabels.length &&
        (properties.searchSelection || properties.suggestSelection)
    )
    if (useSuggestions && suggestionLabels.length) {
        // NOTE: Create consistent property configuration.
        properties.suggestSelection = !properties.searchSelection

        let index = 0
        for (const suggestion of suggestionLabels) {
            if (isFunction(properties.children)) {
                const result: null | ReactElement = properties.children({
                    index,
                    normalizedSelection,
                    properties,
                    query: properties.representation as string,
                    suggestion,
                    value: suggestionValues[index] as Type
                })

                if (result) {
                    currentRenderableSuggestions.push(result)
                    currentSuggestionLabels.push(suggestion)
                    currentSuggestionValues.push(suggestionValues[index])
                }
            } else if (
                !properties.representation ||
                properties.suggestionCreator ||
                suggestionMatches(
                    suggestion as string, properties.representation as string
                )
            ) {
                const marked = (mark(
                    String(suggestion),
                    (
                        properties.representation as string | null
                    )?.split(' ') || '',
                    {
                        marker: (foundWord: string): Array<string> =>
                            /*
                                Just indicate a marked word by wrapping a
                                single element with an array.
                            */
                            [foundWord],
                        skipTagDelimitedParts: null
                    }
                ) as Array<[string] | string>)
                    .map((
                        item: string | [string], index: number
                    ): ReactElement =>
                        Array.isArray(item) ?
                            <span
                                className={
                                    CSS_CLASS_NAMES
                                        .textInputSuggestionsSuggestionMark
                                }
                                key={index}
                            >{item[0]}</span> :
                            <span key={index}>{item}</span>
                    )
                currentRenderableSuggestions.push(marked)
                currentSuggestionLabels.push(suggestion)
                currentSuggestionValues.push(suggestionValues[index])
            }

            index += 1
        }
    }
    const isSelection: boolean =
        (Boolean(normalizedSelection) || Boolean(properties.labels)) &&
        !useSuggestions
    // endregion
    // region determine type specific constraints
    const typeTextConstraints: Mapping<unknown> = {}
    if (properties.type === 'number') {
        typeTextConstraints.step = properties.step

        if (properties.maximum !== Infinity)
            typeTextConstraints.max = properties.maximum
        if (properties.minimum !== -Infinity)
            typeTextConstraints.min = properties.minimum
    } else if (properties.type === 'string') {
        if (
            properties.maximumLength >= 0 &&
            properties.maximumLength !== Infinity
        )
            typeTextConstraints.maximumLength = properties.maximumLength
        if (properties.minimumLength > 0)
            typeTextConstraints.minimumLength = properties.minimumLength

        if (properties.editor !== 'plain')
            typeTextConstraints.rows = properties.rows
    } else if ([
        'date', 'date-local',
        'date', 'date-local',
        'datetime', 'datetime-local',
        'time', 'time-local'
    ].includes(properties.type as string)) {
        typeTextConstraints.step = properties.step

        if (properties.maximum !== Infinity)
            typeTextConstraints.max = formatValue<Type>(
                properties,
                properties.maximum as
                    unknown as
                    Type,
                transformer
            )
        if (properties.minimum !== -Infinity)
            typeTextConstraints.min = formatValue<Type>(
                properties,
                properties.minimum as
                    unknown as
                    Type,
                transformer
            )
    }
    // endregion
    // region live-cycle
    /// region input element property synchronization
    /**
     * Is triggered immediate after a re-rendering. Connects error message
     * with input element.
     */
    useEffect(
        () => {
            if (inputReference?.input) {
                let input = inputReference.input as
                    HTMLElement |
                    TextAreaReference |
                    EditorReference |
                    undefined

                if (Object.prototype.hasOwnProperty.call(input, 'input')) {
                    input =
                        (input as Partial<TextAreaReference | EditorReference>)
                            .input as
                            HTMLElement | TextAreaReference | undefined
                    if (
                        input &&
                        Object.prototype.hasOwnProperty.call(input, 'input')
                    )
                        input = (input as Partial<TextAreaReference>).input as
                            HTMLElement
                }

                if (!input)
                    return

                const inputDomNode = input as HTMLElement

                const determinedAttributes: Mapping<
                    boolean | number | string
                > = {}
                const attributesToRemove: Array<string> = []

                // Apply aria attributes regarding validation state.
                if (properties.valid) {
                    attributesToRemove.push('ariaErrormessage')
                    attributesToRemove.push('ariaInvalid')
                } else {
                    determinedAttributes.ariaErrormessage =
                        `${id}-error-message`
                    determinedAttributes.ariaInvalid = 'true'
                }

                // Apply aria attributes regarding searching.
                if (useSuggestions) {
                    if (inputDomNode.getAttribute('type') !== 'search')
                        determinedAttributes.role = 'searchbox'

                    determinedAttributes.ariaAutocomplete =
                        properties.searchSelection ? 'inline' : 'list'
                } else {
                    attributesToRemove.push('searchbox')
                    attributesToRemove.push('ariaAutocomplete')
                }

                if (properties.showDeclaration)
                    determinedAttributes.ariaDescribedby = `${id}-declaration`
                else
                    attributesToRemove.push('ariaDescribedby')

                const attributes = {
                    ...determinedAttributes, ...properties.attributes || {}
                }

                // Apply configured native input properties.
                for (const [name, value] of Object.entries(attributes)) {
                    const attributeName: string = camelCaseToDelimited(name)

                    if (typeof value === 'boolean')
                        if (value)
                            inputDomNode.setAttribute(attributeName, '')
                        else
                            inputDomNode.removeAttribute(attributeName)
                    else
                        inputDomNode.setAttribute(attributeName, String(value))
                }

                for (const name of attributesToRemove) {
                    const attributeName: string = camelCaseToDelimited(name)
                    if (inputDomNode.hasAttribute(attributeName))
                        inputDomNode.removeAttribute(attributeName)
                }
            }
        },
        [
            inputReference?.input,
            useSuggestions,
            properties.searchSelection,
            properties.showDeclaration,
            properties.attributes
        ]
    )
    /// endregion
    /// region apply missing initial aria attribute regarding menu popup state.
    /**
     * Is triggered immediate after a re-rendering. Sets initial aria list box
     * opening and hidden state.
     */
    useEffect(() => {
        if (isSelection) {
            const selectionWrapper: HTMLElement | null | undefined =
                wrapperReference?.querySelector('[aria-haspopup="listbox"]')
            if (selectionWrapper) {
                if (!selectionWrapper.hasAttribute('aria-expanded'))
                    selectionWrapper.setAttribute('aria-expanded', 'false')

                const activeIcon: HTMLElement | null = selectionWrapper
                    .querySelector('.mdc-select__dropdown-icon-active')
                if (activeIcon && !activeIcon.hasAttribute('aria-hidden'))
                    activeIcon.setAttribute('aria-hidden', 'true')

                const inactiveIcon: HTMLElement | null = selectionWrapper
                    .querySelector('.mdc-select__dropdown-icon-inactive')
                if (inactiveIcon && !inactiveIcon.hasAttribute('aria-hidden'))
                    inactiveIcon.setAttribute('aria-hidden', 'true')
            }
        }
    })
    /// endregion
    /// region avoid accidentally opening select menu.
    /**
     * Is triggered immediate after a re-rendering. Captures key down events
     * on disabled select fields.
     * @returns Nothing.
     */
    useEffect((): undefined | (() => void) => {
        if (isSelection) {
            const selectionWrapper: HTMLElement | null | undefined =
                wrapperReference?.querySelector('[aria-haspopup="listbox"]')
            if (selectionWrapper) {
                /**
                 * Stops propagation of key down events while the select field
                 * is disabled.
                 * @param event - Keyboard event to handle.
                 */
                const handler = (event: KeyboardEvent) => {
                    if (properties.disabled)
                        event.stopPropagation()
                }

                selectionWrapper.addEventListener('keydown', handler, true)

                return () => {
                    selectionWrapper.removeEventListener(
                        'keydown', handler, true
                    )
                }
            }
        }
    })
    /// endregion
    useEffect(
        () => {
            if (properties.triggerInitialPropertiesConsolidation)
                onChange(new Event(
                    'genericInitialPropertiesConsolidation'
                ) as unknown as GenericEvent)
        },
        []
    )
    // endregion
    const editorProperties = {} as
        CodeEditorProperties | RichTextEditorProperties
    if (isAdvancedEditor)
        if (
            properties.editor.startsWith('code(') &&
            properties.editor.endsWith(')')
        ) {
            const modeName = properties.editor.substring(
                'code('.length, properties.editor.length - 1
            )
            if (modeName)
                /*
                    NOTE: The code editor determines its language support to
                    load it only when needed.
                */
                editorProperties.editor = {modeName}
        } else
            editorProperties.editor = TIPTAP_DEFAULT_OPTIONS
    // region main markup
    return <WrapConfigurations
        strict={TextInput.strict}
        themeConfiguration={properties.themeConfiguration}
        tooltip={properties.tooltip}
    >
        <div
            ref={setWrapperReference}

            className={[CSS_CLASS_NAMES.textInput]
                .concat(properties.className)
                .join(' ')
            }
            style={properties.styles}

            onBlur={onBlur}
            onKeyDown={onKeyDown}

            {...(useSuggestions ? {role: 'search'} : {})}
        >
            {wrapAnimationConditionally(
                <Select<Type>
                    {...textInputProperties}

                    name={properties.name}

                    onChange={onChangeValue}
                    onClick={onClick}
                    onKeyDown={useMemorizedValue(
                        (event: ReactKeyboardEvent) => {
                            /*
                                Avoid scrolling page interactions when
                                navigating through option.
                            */
                            if (!(properties.disabled || event.code === 'Tab'))
                                event.preventDefault()
                        }
                    )}

                    options={normalizedSelection as NormalizedSelection}
                    value={properties.value as Type}
                />,
                isSelection
            )}
            {isAdvancedEditor ?
                <Suspense fallback="">{isCodeEditor ?
                    wrapAnimationConditionally(
                        <CodeEditorComponent
                            {...textInputProperties}
                            {...typeTextInputProperties as
                                Partial<CodeEditorProperties>
                            }
                            {...typeTextConstraints}

                            onChange={onChangeValue as
                                CodeEditorProperties['onChange']
                            }

                            {...editorProperties as
                                Partial<CodeEditorProperties>
                            }

                            ref={
                                setInputReference as
                                    unknown as
                                    RefObject<CodeMirrorReference>
                            }
                        />,
                        isAdvancedEditor
                    ) :
                    <RichTextEditorComponent
                        {...textInputProperties as
                            Partial<RichTextEditorProperties>
                        }
                        {...typeTextInputProperties as
                            Partial<RichTextEditorProperties>
                        }
                        {...typeTextConstraints}

                        onChange={onChangeValue as
                            RichTextEditorProperties['onChange']
                        }

                        {...editorProperties as
                            Partial<RichTextEditorProperties>
                        }

                        ref={
                            setInputReference as
                                unknown as
                                RefObject<TipTapReference>
                        }
                    />
                }</Suspense> :
                ''
            }
            {wrapAnimationConditionally(
                <div>
                    {useSuggestions ?
                        <Menu
                            ref={
                                setMenuReference as
                                    unknown as
                                    RefObject<MenuReference>
                            }

                            onKeyDown={preventEnterKeyPropagation}
                            pending={selection instanceof AbortController}

                            classNames={[CSS_CLASS_NAMES.textInputSuggestions]}
                            itemClassNames={[
                                CSS_CLASS_NAMES.textInputSuggestionsSuggestion
                            ]}
                            pendingClassNames={[
                                CSS_CLASS_NAMES.textInputSuggestionsPending
                            ]}

                            onFocus={onFocus}
                            onSelect={(event: SyntheticEvent) => {
                                onChangeValue(
                                    currentSuggestionValues[
                                        (event as
                                            unknown as
                                            {detail: {index: number}}
                                        )
                                            .detail.index
                                    ] as Type,
                                    (event as
                                        unknown as
                                        {detail: {index: number}}
                                    ).detail.index
                                )
                                setIsSuggestionOpen(false)
                            }}
                            open={
                                Boolean(currentSuggestionLabels.length) &&
                                isSuggestionOpen &&
                                /*
                                    NOTE: If single possibility is already
                                    selected avoid showing this suggestion.
                                */
                                !(
                                    currentSuggestionLabels.length === 1 &&
                                    currentSuggestionLabels[0] ===
                                        properties.representation
                                )
                            }

                            options={currentRenderableSuggestions}
                        /> :
                        ''
                    }
                    {
                        properties.type === 'string' &&
                        properties.editor !== 'plain' ?
                            <Textarea
                                {...textInputProperties as
                                    Partial<TextInputProperties<string>>
                                }
                                {...typeTextInputProperties as
                                    Partial<TypeTextInputProperties<string>>
                                }
                                {...typeTextConstraints as
                                    Partial<TypeTextInputProperties<string>>
                                }

                                ref={setInputReference as
                                    unknown as
                                    RefObject<TextAreaReference>
                                }

                                onChange={
                                    onChangeValue as
                                        TextAreaProperties['onChange']
                                }
                            /> :
                            <TextField
                                {...textInputProperties}
                                {...typeTextInputProperties as
                                    Partial<TextFieldProperties>
                                }
                                {...typeTextConstraints}

                                onChange={onChangeValue as
                                    TextFieldProperties['onChange']
                                }

                                leadingIcon={wrapIconWithTooltip(
                                    applyIconPreset(properties.leadingIcon)
                                )}
                                trailingIcon={wrapIconWithTooltip(
                                    applyIconPreset(properties.trailingIcon)
                                )}

                                type={determineNativeType(properties)}
                            />
                    }
                </div>,
                !(isAdvancedEditor || isSelection),
                properties.editor.startsWith('code')
            )}
        </div>
    </WrapConfigurations>
    /// endregion
}
// NOTE: This is useful in react dev tools.
TextInputInner.displayName = 'TextInput/index'
/**
 * Wrapping web component compatible react component.
 * @property defaultModelState - Initial model state.
 * @property defaultProperties - Initial property configuration.
 * @property locales - Defines input formatting locales.
 * @property propTypes - Triggers reacts runtime property value checks.
 * @property strict - Indicates whether we should wrap render output in react's
 * strict component.
 * @property transformer - Text input data transformation specifications.
 * @property wrapped - Wrapped component.
 * @param props - Given components properties.
 * @param reference - Reference object to forward internal state.
 * @returns React elements.
 */
export const TextInput = memoize(forwardRef(TextInputInner)) as
    unknown as
    Component<typeof TextInputInner>
// region static properties
/// region web-component hints
TextInput.wrapped = TextInputInner
TextInput.webComponentAdapterWrapped = 'react'
/// endregion
TextInput.defaultModelState = defaultModelState
/*
    NOTE: We set values to "undefined" to identify whether these values where
    provided via "props" and should shadow a state saved valued.
*/
TextInput.defaultProperties = {
    ...defaultProperties,
    model: {
        ...defaultProperties.model,
        // Trigger initial determination.
        state: undefined as unknown as ModelState,
        value: undefined
    },
    representation: undefined,
    value: undefined
}
TextInput.locales = LOCALES
TextInput.propTypes = propertyTypes as PropertiesValidationMap
TextInput.renderProperties = renderProperties
TextInput.strict = false
TextInput.transformer = TRANSFORMER
// endregion
export default TextInput
